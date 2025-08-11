// const { Queue, Worker } = require('bullmq');
// const IORedis = require('ioredis');
// const { v4: uuidv4 } = require('uuid');
// const CommonMethod = require('./common-method');
// const StorageService = require('../services/storage-service');

// const REDIS_HOST = process.env.REDIS_HOST || '127.0.0.1';
// const REDIS_PORT = process.env.REDIS_PORT ? Number(process.env.REDIS_PORT) : 6379;
// const bullConnection = { host: REDIS_HOST, port: REDIS_PORT };
// const redisConnection = new IORedis({
//   host: REDIS_HOST,
//   port: REDIS_PORT,
//   maxRetriesPerRequest: null
// });

// redisConnection.on('connect', () => {
//   console.log('✅ Connected to Redis at');
// });
// redisConnection.on('error', (err) => {
//   console.error('❌ Redis error:', err);
// });
// redisConnection.on('close', () => {
//   console.warn('⚠️ Redis connection closed');
// });
// redisConnection.on('end', () => {
//   console.warn('⚠️ Redis connection ended');
// });

// // Azure Function compatible background task for site map data upload
// async function backgroundTaskSiteMapDataUpload({ uniqueId, links, botId, frequency, xmlUrl, enableSource, date, time, day }) {
//   let logFileName = CommonMethod.getFileNameForLog()?.['STORAGE_FILE'] || 'storage-file';
//   let worker, queue;
//   let createdDocuments = [];
//   let responseResult = null;

//   try {
//     await CommonMethod.writeNewLog(`${uniqueId} - Starting backgroundTaskSiteMapDataUpload`, logFileName);

//     // Create parent XML document
//     let obj = {
//       sourceType: 'xml',
//       knowledgeBaseName: xmlUrl,
//       knowledgeBaseStatus: 1,
//       url: '',
//       frequency,
//       characterCount: 0,
//       createdBy: new Date().toISOString(),
//       updatedBy: new Date().toISOString(),
//       botId: botId,
//       extention: 'txt',
//       xmlUrl,
//       enableSource,
//       cronStatus: 'completed',
//     };
//     if (date) obj.date = date;
//     if (time) obj.time = time;
//     if (day) obj.day = day;

//     if (frequency == 'hourly') {
//       obj.nextRefreshDate = CommonMethod.getNextHourlyDateUTCForEveryHour();
//       obj.lastRefreshDate = null;
//     } else if (frequency == 'daily') {
//       obj.nextRefreshDate = CommonMethod.getNextSameUtcHourDateUTCForEveryDay();
//       obj.lastRefreshDate = null;
//     } else if (frequency == 'weekly') {
//       obj.nextRefreshDate = CommonMethod.getNextDayAtHourUTCForEveryWeek(day, time);
//       obj.lastRefreshDate = null;
//     } else if (frequency == 'monthly') {
//       obj.nextRefreshDate = CommonMethod.getNextMonthAtDateAndHourUTCForEveryMonth(date, time);
//       obj.lastRefreshDate = null;
//     }

//     let data = [{ ...obj, isParentXml: true, sourceType: 'xml' }];
//     responseResult = await StorageService.createManyKnowledge(data, logFileName, uniqueId);
//     await CommonMethod.writeNewLog(`${uniqueId} - Created parent XML document. Response: ${JSON.stringify(responseResult)}`, logFileName);

//     // Setup BullMQ queue and worker
//     const queueName = `sitemapQueue-${uniqueId}`;
//     queue = new Queue(queueName, { connection: bullConnection });

//     const processUrl = async (job) => {
//       const url = job.data.url;
//       try {
//         await CommonMethod.writeNewLog(`${uniqueId} - Start processing URL in queue: ${url}`, logFileName);
//         let content = await StorageService.websiteDataScrape(botId, url, logFileName, uniqueId);
//         if (content) {
//           const fileUrl = await StorageService.uploadTextFile(content, botId, url, false, logFileName, uniqueId);
//           await CommonMethod.writeNewLog(`${uniqueId} - Uploaded file for URL: ${url}, received fileUrl: ${fileUrl}`, logFileName);
//           if (fileUrl) {
//             let obj = {
//               sourceType: 'sitemap',
//               knowledgeBaseName: url,
//               knowledgeBaseStatus: 0,
//               url: fileUrl,
//               frequency,
//               characterCount: content?.length,
//               createdBy: new Date().toISOString(),
//               updatedBy: new Date().toISOString(),
//               botId: botId,
//               extention: 'txt',
//               xmlUrl,
//               enableSource,
//               isParentXml: false,
//               parentXmlId: responseResult?.[0]?.id || null
//             };
//             if (date) obj.date = date;
//             if (time) obj.time = time;
//             if (day) obj.day = day;

//             if (frequency == 'hourly') {
//               obj.nextRefreshDate = CommonMethod.getNextHourlyDateUTCForEveryHour();
//               obj.lastRefreshDate = null;
//             } else if (frequency == 'daily') {
//               obj.nextRefreshDate = CommonMethod.getNextSameUtcHourDateUTCForEveryDay();
//               obj.lastRefreshDate = null;
//             } else if (frequency == 'weekly') {
//               obj.nextRefreshDate = CommonMethod.getNextDayAtHourUTCForEveryWeek(day, time);
//               obj.lastRefreshDate = null;
//             } else if (frequency == 'monthly') {
//               obj.nextRefreshDate = CommonMethod.getNextMonthAtDateAndHourUTCForEveryMonth(date, time);
//               obj.lastRefreshDate = null;
//             }

//             let data = [{ ...obj }];
//             let response = await StorageService.createManyKnowledge(data, logFileName, uniqueId);
//             await CommonMethod.writeNewLog(`${uniqueId} - Created sitemap document for URL: ${url}, response: ${JSON.stringify(response)}`, logFileName);
//             if (response.length && response?.[0]) {
//               if (Array.isArray(response[0])) {
//                 createdDocuments.push(...response[0]);
//               } else {
//                 createdDocuments.push(response[0]);
//               }
//             }
//             obj = null;
//             data = null;
//           }
//           content = null;
//         }
//         await CommonMethod.writeNewLog(`${uniqueId} - Finished processing URL in queue: ${url}`, logFileName);
//       } catch (err) {
//         await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error processing URL in queue (${url}): ${err.message}`, logFileName);
//       }
//     };

//     worker = new Worker(queueName, processUrl, {
//       connection: redisConnection,
//       concurrency: 1
//     });

//     worker.on("completed", async (job) => {
//       await CommonMethod.writeNewLog(`${uniqueId} - Completed job for URL: ${job.data.url}`, logFileName);
//     });

//     for (const url of links) {
//       await queue.add('processUrl', { url });
//       await CommonMethod.writeNewLog(`${uniqueId} - Pushed URL to queue: ${url}`, logFileName);
//     }

//     await new Promise(async (resolve) => {
//       const interval = setInterval(async () => {
//         const counts = await queue.getJobCounts();
//         if (counts.waiting === 0 && counts.active === 0) {
//           clearInterval(interval);
//           resolve();
//         }
//       }, 100);
//     });

//     if (createdDocuments.length) {
//       if (process.env?.INFRA_PROVIDER?.toLowerCase() === 'aws' && createdDocuments?.length) {
//         let job_id = await StorageService.startIngestionJob(uniqueId);
//         await CommonMethod.writeNewLog(`${uniqueId} - Ingestion job started with ID: ${job_id}`, logFileName);
//         if (job_id) {
//           let id = Math.random()?.toString(36)?.substring(2, 8);
//           await StorageService.createIngestionJob({
//             PK: `BOT#${botId}`,
//             ingestionJobId: job_id,
//             createAt: new Date().toISOString(),
//             noOfDocuments: createdDocuments.length,
//             status: 0,
//             SK: `INGESTIONID#${job_id}#${id}`,
//           }, job_id, uniqueId);
//           await StorageService.bulkUpdateIngestionJobIdKnowledgeBaseStatus(createdDocuments, { ingestionJobId: job_id }, logFileName, uniqueId);
//         }
//       } else if (process.env?.INFRA_PROVIDER?.toLowerCase() === 'azure' && createdDocuments?.length) {
//         try {
//           let job_id = uuidv4().split('-')[0];
//           await StorageService.startIngestionJob(uniqueId);
//           const indexerData = {
//             status: 0,
//             ingestionJobId: job_id,
//             ingestionTime: new Date().toISOString(),
//             noOfDocuments: createdDocuments.length,
//             botId: botId,
//           };
//           await StorageService.createIngestionJob(indexerData, logFileName, uniqueId);
//           await StorageService.bulkUpdateIngestionJobIdKnowledgeBaseStatus(createdDocuments, { ingestionJobId: job_id }, logFileName, uniqueId);
//         } catch (error) {
//           await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error processing uploaded files for training on Azure: ${error.message}`, logFileName);
//         }
//       }
//       await CommonMethod.writeNewLog(`${uniqueId} - processUploadedFilesForTraining completed successfully`, logFileName);
//     }

//     await CommonMethod.writeNewLog(`${uniqueId} - Background task completed`, logFileName);
//     return { status: 'completed', createdDocuments };

//   } catch (error) {
//     await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in background task: ${error.message}`, logFileName);
//     return { status: 'error', error: error.message };
//   } finally {
//     if (worker) { await worker.close().catch(() => {}); worker = null; }
//     if (queue) { await queue.close().catch(() => {}); queue = null; }
//     if (redisConnection) { await redisConnection.quit().catch(() => {}); }
//     createdDocuments = null;
//     responseResult = null;
//     logFileName = null;
//     botId = null;
//     frequency = null;
//     xmlUrl = null;
//     enableSource = null;
//     date = null;
//     time = null;
//     day = null;
//     const used = process.memoryUsage();
//     console.log(`Memory usage after cleanup: RSS=${used.rss}, HeapUsed=${used.heapUsed}`);
//   }
// }

// module.exports = backgroundTaskSiteMapDataUpload;


const { ServiceBusClient } = require('@azure/service-bus');
const { v4: uuidv4 } = require('uuid');
const CommonMethod = require('./common-method');
const StorageService = require('../services/storage-service');

const connectionString = process.env.AZURE_SERVICE_BUS_CONNECTION_STRING;
const queueName = 'dev-sqs'; // You must create this in Azure Portal


async function backgroundTaskSiteMapDataUpload({ uniqueId, links, botId, frequency, xmlUrl, enableSource, date, time, day }, context) {
  context.log(`Using Service Bus connection string: ${connectionString}, queue: ${queueName}`);
  let logFileName = CommonMethod.getFileNameForLog()?.['STORAGE_FILE'] || 'storage-file';
  let createdDocuments = [];
  let responseResult = null;

  try {
    await CommonMethod.writeNewLog(`${uniqueId} - Starting backgroundTaskSiteMapDataUpload`, logFileName);

    // 1. Create parent XML document
    let obj = {
      sourceType: 'xml',
      knowledgeBaseName: xmlUrl,
      knowledgeBaseStatus: 1,
      url: '',
      frequency,
      characterCount: 0,
      createdBy: new Date().toISOString(),
      updatedBy: new Date().toISOString(),
      botId,
      extention: 'txt',
      xmlUrl,
      enableSource,
      cronStatus: 'completed',
      date,
      time,
      day,
    };

    switch (frequency) {
      case 'hourly':
        obj.nextRefreshDate = CommonMethod.getNextHourlyDateUTCForEveryHour();
        break;
      case 'daily':
        obj.nextRefreshDate = CommonMethod.getNextSameUtcHourDateUTCForEveryDay();
        break;
      case 'weekly':
        obj.nextRefreshDate = CommonMethod.getNextDayAtHourUTCForEveryWeek(day, time);
        break;
      case 'monthly':
        obj.nextRefreshDate = CommonMethod.getNextMonthAtDateAndHourUTCForEveryMonth(date, time);
        break;
    }

    const data = [{ ...obj, isParentXml: true }];
    responseResult = await StorageService.createManyKnowledge(data, logFileName, uniqueId, context);

    await CommonMethod.writeNewLog(`${uniqueId} - Created parent XML document. Response: ${JSON.stringify(responseResult)}`, logFileName);

    // 2. Initialize Service Bus Sender
    const sbClient = new ServiceBusClient(connectionString);
    const sender = sbClient.createSender(queueName);


    context.log("links", links);

    // 3. Send each link as a separate message
    for (const url of links) {
      const message = {
        url,
        botId,
        frequency,
        xmlUrl,
        enableSource,
        date,
        time,
        day,
        parentXmlId: responseResult?.[0]?.id || null,
        uniqueId
      };

      await sender.sendMessages({ body: message }, context);
      await CommonMethod.writeNewLog(`${uniqueId} - Sent URL to Service Bus: ${url}`, logFileName);
    }

    await sender.close();
    await sbClient.close();

    // 4. Done. Ingestion will happen later after Azure Function completes
    await CommonMethod.writeNewLog(`${uniqueId} - All URLs enqueued to Service Bus`, logFileName);
    return { status: 'queued', parentXmlId: responseResult?.[0]?.id, totalLinks: links.length };

  } catch (error) {
    await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in backgroundTaskSiteMapDataUpload: ${error.message}`, logFileName);
    return { status: 'error', error: error.message };
  } finally {
    createdDocuments = null;
    responseResult = null;
    logFileName = null;
    const used = process.memoryUsage();
    console.log(`Memory usage after cleanup: RSS=${used.rss}, HeapUsed=${used.heapUsed}`);
  }
}

module.exports = backgroundTaskSiteMapDataUpload;

