const CommonMethod = require("../utills/common-method");
const ErrorSendEmailService = require("../services/error-send-email");
const { ServiceBusClient } = require("@azure/service-bus");

module.exports = async function (uniqueId, context) {
  const StorageService = require("../services/storage-service.js");

  const FILE_NAMES = CommonMethod.getFileNameForLog();
  const logFileName = FILE_NAMES["STORAGE_FILE"];

  const serviceBusConnectionString = process.env.AZURE_SERVICE_BUS_CONNECTION_STRING;
  const websiteQueueName = process.env.AZURE_WEBSITE_QUEUE_NAME || "website-data-queue";
  const sitemapQueueName = process.env.AZURE_SITEMAP_QUEUE_NAME || "sitemap-data-queue";
  const zipQueueName = process.env.AZURE_ZIP_QUEUE_NAME || "zip-data-queue";

  let sbClient, websiteSender, sitemapSender, zipSender;
  if (serviceBusConnectionString) {
    sbClient = new ServiceBusClient(serviceBusConnectionString);
    websiteSender = sbClient.createSender(websiteQueueName);
    sitemapSender = sbClient.createSender(sitemapQueueName);
    zipSender = sbClient.createSender(zipQueueName);
  }

  await CommonMethod.writeNewLog(
    `${uniqueId} - Starting background task for processing ingestion jobs for knowledge base training.`,
    logFileName
  );

  try {
    await StorageService.getKnowledgeBaseScheduleData(
      logFileName,
      uniqueId,
      async (item, type) => {
        let sender = null;
        if (type === "website") sender = websiteSender;
        else if (type === "sitemap") sender = sitemapSender;
        else if (type === "zip") sender = zipSender;

        context.log("itemmmmmmmmmmmmmmm", item)

        if (sender) {
          try {
            await sender.sendMessages({ body: JSON.stringify(item) }, context);
            await CommonMethod.writeNewLog(
              ` ${uniqueId} - Sent item to Service Bus (${type}): ${JSON.stringify(item)}`,
              logFileName
            );
          } catch (err) {
            await CommonMethod.writeNewLog(
              ` ${uniqueId} - ❌ Error sending to Service Bus (${type}): ${err.message}`,
              logFileName
            );
          }
        } else {
          await CommonMethod.writeNewLog(
            ` ${uniqueId} - ⚠️ Unknown type or missing sender for item: ${JSON.stringify(item)}`,
            logFileName
          );
        }
      },
      context
    );

    await StorageService.getKnowledgeBaseListJobIdNullAndUpdateIngetionStatus(uniqueId, 0, context);
    await CommonMethod.writeNewLog(
      `${uniqueId} - All ingestion jobs processed and sent to queues.`,
      logFileName
    );
    context.log("All ingestion jobs processed and dispatched.");
  } catch (error) {
    await CommonMethod.writeNewLog(`Error in Cron job: ${error.message}`, logFileName);
    context.log(`Error in processUploadedFilesForTraining: ${error.message}`);
  } finally {
    if (websiteSender) await websiteSender.close().catch(() => {});
    if (sitemapSender) await sitemapSender.close().catch(() => {});
    if (zipSender) await zipSender.close().catch(() => {});
    if (sbClient) await sbClient.close().catch(() => {});
  }
};
