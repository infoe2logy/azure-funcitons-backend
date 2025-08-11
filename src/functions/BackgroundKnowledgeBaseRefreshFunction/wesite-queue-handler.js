const CommonMethod = require("../../common/utills/common-method");
const StorageService = require("../../common/services/storage-service");
const ErrorSendEmailService = require("../../common/services/error-send-email");

module.exports = async function (message, context) {
  context.log("Received Service Bus message:", message);
  const uniqueId = Date.now().toString();
  const FILE_NAMES = CommonMethod.getFileNameForLog();
  const logFileName = FILE_NAMES["STORAGE_FILE"];

  await CommonMethod.writeNewLog(`${uniqueId} - Processing website data message`, logFileName);

  try {
    const item = typeof message === "string" ? JSON.parse(message) : message;
    let content = "";
    let fileUrl = "";
    try {
      await CommonMethod.writeNewLog(
        `${uniqueId} - web url = ${item.url} scrape started`,
        logFileName
      );
      content = await StorageService.websiteDataScrape(
        item.botId,
        item.knowledgeBaseName,
        logFileName,
        uniqueId,
        context
      );
      await CommonMethod.writeNewLog(
        `${uniqueId} - web url = ${item.url} scrape end, Content length ${content?.length}`,
        logFileName
      );
      let previousCount = Number(item?.characterCount) || 0;
      if (content) {
        if (content.length === previousCount) {
          await CommonMethod.writeNewLog(
            `${uniqueId} - Content not updated for this url = ${item.url}`,
            logFileName
          );
          await StorageService.bulkUpdateKnowledgeBaseData(
            [{ ...item }],
            logFileName,
            uniqueId
          );
        } else {
          await CommonMethod.writeNewLog(
            `${uniqueId} - Upload file into bucket started`,
            logFileName
          );
          fileUrl = await StorageService.uploadTextFile(
            content,
            item.botId,
            item.url,
            true,
            logFileName,
            uniqueId
          );
          await CommonMethod.writeNewLog(
            `${uniqueId} - Upload file into bucket end and new URL = ${fileUrl}`,
            logFileName
          );
          if (fileUrl) {
            await StorageService.bulkUpdateKnowledgeBaseData(
              [{ ...item, knowledgeBaseStatus: 0, ingestionJobId: null }],
              logFileName,
              uniqueId
            );
          }
        }
      } else {
        await CommonMethod.writeNewLog(
          `${uniqueId} - No content change for url = ${item.url}, skipping upload.`,
          logFileName
        );
      }
    } catch (err) {
      await CommonMethod.writeNewLog(
        `${uniqueId} - Error processing website data: ${err.message}`,
        logFileName
      );
      await StorageService.bulkUpdateKnowledgeBaseStatus(
        [{ ...item }],
        logFileName,
        uniqueId
      );
    }
  } catch (err) {
    await CommonMethod.writeNewLog(
      `❌ Error in WebsiteDataProcessFunction: ${err.message}`,
      logFileName
    );
    context.log("Error processing website data message", err);
  }
};