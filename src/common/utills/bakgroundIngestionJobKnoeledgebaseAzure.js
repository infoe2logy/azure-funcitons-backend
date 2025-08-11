const CommonMethod = require("../utills/common-method");
const ErrorSendEmailService = require("../services/error-send-email");
const { CosmosClient } = require('@azure/cosmos');
const { ServiceBusClient } = require("@azure/service-bus");

module.exports = async function (uniqueId, context) {
  const StorageService = require("../services/storage-service.js");

  context.log("StorageService: ", StorageService);
  
  const FILE_NAMES = CommonMethod.getFileNameForLog();
  const logFileName = FILE_NAMES["STORAGE_FILE"];
  const serviceBusConnectionString = process.env.AZURE_SERVICE_BUS_CONNECTION_STRING;
  const serviceBusQueueName = process.env.AZURE_INGESTION_QUEUE_NAME || "dev-injestionJob-sqs";
  let sbClient, sbSender;
  if (serviceBusConnectionString) {
    context.log(`Service Bus Connection String: ${serviceBusConnectionString}`);
    context.log(`Service Bus Queue Name: ${serviceBusQueueName}`);
    sbClient = new ServiceBusClient(serviceBusConnectionString);
    sbSender = sbClient.createSender(serviceBusQueueName);
  }


  await CommonMethod.writeNewLog(
    `${uniqueId} - Starting background task for processing ingestion jobs for knowledge base training.`,
    logFileName
  );
  let CREDENTIAILS, cosmosClient, database, container;
  try {
    CREDENTIAILS = await CommonMethod.getSecretValueCredentialOfAzure(context);
    cosmosClient = new CosmosClient(CREDENTIAILS.AZURECOSMOSCONNECTIONSTRING);
    database = cosmosClient.database(CREDENTIAILS.AZURECOSMOSDBNAME);
    container = database.container(CREDENTIAILS.TABLEBOTINGESTIONKNOLEDGEBASE);

    async function* getIngestionJobKnowledgeBaseStream(uniqueId, container, batchSize = 2) {
      let logFileName = CommonMethod.getFileNameForLog()?.STORAGE_FILE;
      await CommonMethod.writeNewLog(`${uniqueId} - Starting getIngestionJobKnowledgeBase (stream) [CosmosDB]`, logFileName);

      let continuationToken = undefined;
      const querySpec = {
        query: "SELECT * FROM c WHERE c.status != @statusVal",
        parameters: [
          { name: "@statusVal", value: 1 }
        ]
      };

      try {
        do {
          // Fetch a page of results
          const { resources: items, continuationToken: nextToken } = await container.items
            .query(querySpec, { maxItemCount: batchSize, continuationToken })
            .fetchNext();


            context.log(`retrieved items data : ${items} `)

          await CommonMethod.writeNewLog(
            `${uniqueId} - Fetched ${items.length} ${JSON.stringify(items)} items from CosmosDB`,
            logFileName
          );

          await CommonMethod.writeNewLog(
            `${uniqueId} - Processing items from CosmosDB : ${items}`,
            logFileName
          );

          for (const item of items) {
            yield item;
          }

          continuationToken = nextToken;
        } while (continuationToken);

        await CommonMethod.writeNewLog(
          `${uniqueId} - Ingestion job knowledge base status streamed successfully [CosmosDB]`,
          logFileName
        );
      } catch (error) {
        await CommonMethod.writeNewLog(
          `${uniqueId} - Error in getIngestionJobKnowledgeBaseStatus (stream) [CosmosDB]: ${error.message}`,
          logFileName
        );
        throw error;
      }
    }

    for await (const item of getIngestionJobKnowledgeBaseStream(uniqueId, container, 1)) {

      context.log(`Processing item: ${JSON.stringify(item)}, item id: ${item}`);
      // Send to Azure Service Bus
      if (sbSender) {
        try {
          await sbSender.sendMessages({ body: JSON.stringify(item) });
          await CommonMethod.writeNewLog(`Sent item to Service Bus: ${JSON.stringify(item)}`, logFileName);
        } catch (err) {
          await CommonMethod.writeNewLog(`❌ Error sending to Service Bus: ${err.message}`, logFileName);
        }
      }
    }

    await StorageService.getKnowledgeBaseListJobIdNullAndUpdateIngetionStatus(uniqueId, 0, context);
    await CommonMethod.writeNewLog(
      `${uniqueId} - All ingestion jobs processed.`,
      logFileName
    );
    // if (global.gc) global.gc();
    context.log("All ingestion jobs processed successfully");
  } catch (error) {
    await CommonMethod.writeNewLog(`Error in Cron job: ${error.message}`, logFileName);
    context.log(`Error in processUploadedFilesForTraining: ${error.message}`);
  } finally {
    // Close Service Bus client
    if (typeof sbSender !== 'undefined' && sbSender) {
      await sbSender.close().catch(() => { });
    }
    if (typeof sbClient !== 'undefined' && sbClient) {
      await sbClient.close().catch(() => { });
    }
    // if (global.gc) global.gc();
    cosmosClient = null;
    database = null;
    container = null;
    CREDENTIAILS = null;
    const used = process.memoryUsage();
    context.log(`Memory usage after cleanup: RSS=${used.rss}, HeapUsed=${used.heapUsed}`);
  }
};

