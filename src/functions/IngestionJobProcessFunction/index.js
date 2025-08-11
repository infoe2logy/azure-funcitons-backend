const CommonMethod = require("../../common/utills/common-method");
const StorageService = require("../../common/services/storage-service");
const ErrorSendEmailService = require("../../common/services/error-send-email");
const { CosmosClient } = require("@azure/cosmos");

module.exports = async function (message, context) {

  context.log("messages", message)
  const uniqueId = Date.now().toString();
  const FILE_NAMES = CommonMethod.getFileNameForLog();
  const logFileName = FILE_NAMES["STORAGE_FILE"];

  await CommonMethod.writeNewLog(`${uniqueId} - Received Service Bus message`, logFileName);

  try {
    const item = typeof message === "string" ? JSON.parse(message) : message;
    const CREDENTIAILS = await StorageService.getCrendentials(context);

    const cosmosClient = new CosmosClient(CREDENTIAILS.AZURECOSMOSCONNECTIONSTRING);
    const database = cosmosClient.database(CREDENTIAILS.AZURECOSMOSDBNAME);
    const container = database.container(CREDENTIAILS.TABLEBOTINGESTIONKNOLEDGEBASE);

    context.log("ingestionJobId", item.ingestionJobId)

    if (item.ingestionJobId) {
      const ingestionStatusResponse = await StorageService.getIndexerJobStatus(
        item.ingestionJobId,
        item.ingestionTime,
        logFileName,
        uniqueId,
        context
      );
      const ingestionStatus = ingestionStatusResponse?.status;

      context.log("ingestionStatusResponse", ingestionStatusResponse)

      switch (ingestionStatus) {
        case "inProgress":
          await StorageService.updateIngestionJobStatus(item, 2, logFileName, uniqueId, context);
          break;
        case "success":
          await StorageService.updateIngestionJobStatus(item, 1, logFileName, uniqueId, context);
          await StorageService.getKnowledgeBaseListAndUpdateIngetionStatus(item, 1, logFileName, uniqueId, context);
          break;
        case "transientFailure":
          await StorageService.updateIngestionJobStatus(item, 5, logFileName, uniqueId, context);
          await StorageService.getKnowledgeBaseListAndUpdateIngetionStatus(item, 5, logFileName, uniqueId, context);
          await ErrorSendEmailService.sendEmailToDevForKnowledgeBaseTraningStatus({
            ...item,
            status: ingestionStatus,
            statistics: JSON.stringify(ingestionStatusResponse?.ingestionJob?.statistics),
          }, uniqueId, context);
          break;
      }
    } else {
      await CommonMethod.writeNewLog(`${uniqueId} - ⚠️ Missing ingestionJobId`, logFileName);
    }
  } catch (err) {
    await CommonMethod.writeNewLog(`❌ Error in Service Bus Function: ${err.message}`, logFileName);
    context.log("Error processing message", err);
  }
};
