const CommonMethod = require('../../common/utills/common-method');
const StorageService = require('../../common/services/storage-service');

module.exports = async function (message, context ) {


  const {
    url,
    botId,
    frequency,
    xmlUrl,
    enableSource,
    date,
    time,
    day,
    parentXmlId,
    uniqueId
  } = message || {};

  const logFileName = CommonMethod.getFileNameForLog()?.['STORAGE_FILE'] || 'storage-file';

  try {
    await CommonMethod.writeNewLog(`fetched data from the function : 1 : ${message.body} and second is ${JSON.stringify(message)}`, logFileName);
    await CommonMethod.writeNewLog(`${uniqueId} - Start processing URL from Service Bus: ${url}`, logFileName);

    const content = await StorageService.websiteDataScrape(botId, url, logFileName, uniqueId, context);
    if (!content) {
      await CommonMethod.writeNewLog(`${uniqueId} - No content scraped from: ${url}`, logFileName);
      return;
    }

    const fileUrl = await StorageService.uploadTextFile(content, botId, url, false, logFileName, uniqueId);
    await CommonMethod.writeNewLog(`${uniqueId} - Uploaded file for URL: ${url}, fileUrl: ${fileUrl}`, logFileName);

    const doc = {
      sourceType: 'sitemap',
      knowledgeBaseName: url,
      knowledgeBaseStatus: 0,
      url: fileUrl,
      frequency,
      characterCount: content?.length,
      createdBy: new Date().toISOString(),
      updatedBy: new Date().toISOString(),
      botId,
      extention: 'txt',
      xmlUrl,
      enableSource,
      isParentXml: false,
      parentXmlId,
      date,
      time,
      day,
    };

    switch (frequency) {
      case 'hourly':
        doc.nextRefreshDate = CommonMethod.getNextHourlyDateUTCForEveryHour();
        break;
      case 'daily':
        doc.nextRefreshDate = CommonMethod.getNextSameUtcHourDateUTCForEveryDay();
        break;
      case 'weekly':
        doc.nextRefreshDate = CommonMethod.getNextDayAtHourUTCForEveryWeek(day, time);
        break;
      case 'monthly':
        doc.nextRefreshDate = CommonMethod.getNextMonthAtDateAndHourUTCForEveryMonth(date, time);
        break;
    }

    await StorageService.createManyKnowledge([doc], logFileName, uniqueId);
    await CommonMethod.writeNewLog(`${uniqueId} - Finished processing and saved knowledgeBase for URL: ${url}`, logFileName);

  } catch (err) {
    await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error processing URL from Service Bus (${url}): ${err.message}`, logFileName);
  }
};
