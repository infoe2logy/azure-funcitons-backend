const CommonMethod = require("../../common/utills/common-method");
const StorageService = require("../../common/services/storage-service");
const ErrorSendEmailService = require("../../common/services/error-send-email");

module.exports = async function (message, context) {
  context.log("Received Service Bus message:", message);
  const uniqueId = Date.now().toString();
  const FILE_NAMES = CommonMethod.getFileNameForLog();
  const logFileName = FILE_NAMES["STORAGE_FILE"];

  await CommonMethod.writeNewLog(`${uniqueId} - Processing sitemap data message`, logFileName);

  try {
    const item = typeof message === "string" ? JSON.parse(message) : message;
    try {
      await CommonMethod.writeNewLog(
        `${uniqueId} - sitemap url = ${item.xmlUrl} get all link process started`,
        logFileName
      );
      let links = await CommonMethod.getLinksFromXml(
        item.xmlUrl,
        logFileName
      );
      await CommonMethod.writeNewLog(
        `${uniqueId} - sitemap url = ${item.xmlUrl} get all link process end Links = ${JSON.stringify(links)}`,
        logFileName
      );
      for (const link of links) {
        try {
          const encodedUrl = await CommonMethod.base64Encode(link);
          let previousData = await StorageService._fileExistsInDB(
            `${encodedUrl}.txt`,
            item,
            { botId: item.botId, sourceType: "sitemap" },
            uniqueId
          );
          previousData = previousData?.[0] ? previousData[0] : {};
          const content = await StorageService.websiteDataScrape(
            item.botId,
            link,
            logFileName,
            uniqueId, 
            context
          );
          let previousCount = Number(previousData?.characterCount) || 0;
          if (Object.keys(previousData).length > 0) {
            if (content.length === previousCount) {
              await CommonMethod.writeNewLog(
                `${uniqueId} - Content not updated for this url = ${previousData.url}`,
                logFileName
              );
              await StorageService.bulkUpdateKnowledgeBaseData(
                [{ ...previousData }],
                logFileName,
                uniqueId
              );
            } else if (content) {
              const fileUrl = await StorageService.uploadTextFile(
                content,
                item.botId,
                previousData.url,
                true,
                logFileName,
                uniqueId
              );
              if (fileUrl) {
                await StorageService.bulkUpdateKnowledgeBaseData(
                  [{ ...previousData, knowledgeBaseStatus: 0, ingestionJobId: null }],
                  logFileName,
                  uniqueId
                );
              }
            }
          } else if (content) {
            const fileUrl = await StorageService.uploadTextFile(
              content,
              item.botId,
              link,
              false,
              logFileName,
              uniqueId
            );
            if (fileUrl) {
              previousData = {
                sourceType: "sitemap",
                knowledgeBaseName: link,
                knowledgeBaseStatus: 0,
                ingestionJobId: null,
                url: fileUrl,
                frequency: item.frequency,
                characterCount: content?.length,
                createdBy: new Date().toISOString(),
                updatedBy: new Date().toISOString(),
                botId: item?.botId,
                extention: "txt",
                xmlUrl: item?.xmlUrl,
                enableSource: item?.enableSource || false,
                isParentXml: false,
                parentXmlId: item?.id || null,
                nextRefreshDate: item?.nextRefreshDate,
                lastRefreshDate: item?.lastRefreshDate,
              };
              let response = await StorageService.createManyKnowledge(
                [{ ...previousData }],
                logFileName,
                uniqueId
              );
              if (response && response.length) {
                await StorageService.bulkUpdateKnowledgeBaseData(
                  [response[0]],
                  logFileName,
                  uniqueId
                );
              }
            }
          }
        } catch (error) {
          await CommonMethod.writeNewLog(
            `${uniqueId} - Error processing link = ${link} ${error?.message}`,
            logFileName
          );
        }
      }
      await StorageService.bulkUpdateKnowledgeBaseData(
        [{ ...item }],
        logFileName,
        uniqueId
      );
    } catch (err) {
      await CommonMethod.writeNewLog(
        `${uniqueId} - Error processing sitemap data: ${err.message}`,
        logFileName
      );
      await StorageService.bulkUpdateKnowledgeBaseStatus(
        [item],
        logFileName,
        uniqueId
      );
    }
  } catch (err) {
    await CommonMethod.writeNewLog(
      `❌ Error in SitemapDataProcessFunction: ${err.message}`,
      logFileName
    );
    context.log("Error processing sitemap data message", err);
  }
};