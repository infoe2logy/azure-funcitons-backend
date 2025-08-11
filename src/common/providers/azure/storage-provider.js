const { BlobServiceClient } = require('@azure/storage-blob');
const { SearchIndexerClient, AzureKeyCredential } = require('@azure/search-documents');
const StorageProvider = require('../../interfaces/storage-provider');
const { CosmosClient } = require('@azure/cosmos');
const Scraper = require('../../utills/scraper');
const CommonMethod = require('../../utills/common-method');
const { Worker } = require('worker_threads');
const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const ingestionJobHandler = require("../../utills/bakgroundIngestionJobKnoeledgebaseAzure");
const { options } = require('joi');
const scraperUrl = process.env.SCRAPER_URL || 'https://scraper.ipefusion.com/scrape-website';


class AzureStorageProvider extends StorageProvider {
  constructor(AZURE_CREDENTIALS) {
    super();
    this.blobServiceClient = BlobServiceClient.fromConnectionString(AZURE_CREDENTIALS.AZURESTORAGECONNECTIONSTRING);
    this.client = new CosmosClient(AZURE_CREDENTIALS.AZURECOSMOSCONNECTIONSTRING);
    this.databaseName = AZURE_CREDENTIALS.AZURECOSMOSDBNAME || 'chatbot';
    this.containerName = AZURE_CREDENTIALS.TABLEKNOWLEDGEBASE;
    this.UPLOADEDFILESFORTRAININGURL = AZURE_CREDENTIALS.UPLOADEDFILESFORTRAININGURL;
    this.tableBotSetting = AZURE_CREDENTIALS.TABLEBOTSETTING;
    this.endpoint = AZURE_CREDENTIALS.AZUREAISEARCHENDPOINT;
    this.adminKey = AZURE_CREDENTIALS.AZUREAISEARCHKEY;
    this.indexerName = AZURE_CREDENTIALS.AZUREAISEARCHINDEXERNAME;
    this.tableBotJobIngestion = AZURE_CREDENTIALS.TABLEBOTINGESTIONKNOLEDGEBASE;
    this.allCredentials = AZURE_CREDENTIALS;
  } 

  async _getContainer(otherTable = null) {
    const database = this.client.database(this.databaseName);
    const container = database.container(otherTable ? otherTable : this.containerName);
    try {
      await container.read();
    } catch (error) {
      if (error.code !== 404) {
        throw error;
      }
    }
    return container;
  }

  async _extractBlobNameFromUrl(url) {
    const parsedUrl = new URL(url);
    const pathname = parsedUrl.pathname;
    const pathSegments = pathname.split('/');
    const blobName = pathSegments.slice(2).join('/');
    return blobName;
  }

  async uploadFiles(bucketName, filePaths, fileBuffers, logFileName = 'storage-file', uniqueId, context) {
    await CommonMethod.writeNewLog(`${uniqueId} - Starting uploadFiles for bucket: ${bucketName}`, logFileName);
    const containerClient = this.blobServiceClient.getContainerClient(bucketName);
    await CommonMethod.writeNewLog(`${uniqueId} - Obtained container client for bucket: ${bucketName}`, logFileName);
    const uploadedFileUrls = [];
    const uploadPromises = filePaths.map((filePath, i) => {
      const blockBlobClient = containerClient.getBlockBlobClient(filePath);
      CommonMethod.writeNewLog(`${uniqueId} - Preparing to upload file: ${filePath}`, logFileName);
      return blockBlobClient.upload(fileBuffers[i], fileBuffers[i]?.length)
        .then(() => {
          uploadedFileUrls[i] = blockBlobClient.url;
          CommonMethod.writeNewLog(`${uniqueId} - Uploaded file: ${filePath} successfully. URL: ${blockBlobClient.url}`, logFileName);
        })
        .catch(error => {
          CommonMethod.writeNewLog(`${uniqueId} - ❌ Error uploading ${filePath}: ${error.message}`, logFileName);
          uploadedFileUrls[i] = '';
        });
    });
    await Promise.all(uploadPromises);
    await CommonMethod.writeNewLog(`${uniqueId} - All uploads completed. Total files: ${filePaths.length}`, logFileName);
    return uploadedFileUrls;
  }

  async createManyKnowledge(data, logFileName = 'storage-file', uniqueId, context) {
    await CommonMethod.writeNewLog(`${uniqueId} - Starting createManyKnowledge`, logFileName);
    const container = await this._getContainer();
    if (data.length) {
      const elements = [];
      for (const element of data) {
        await CommonMethod.writeNewLog(`${uniqueId} - Processing element for botId: ${element.botId}`, logFileName);
        try {
          const { resource: createdDocument } = await container.items.create(element);
          elements.push(createdDocument);
          await CommonMethod.writeNewLog(`${uniqueId} - Document created successfully: ${JSON.stringify(createdDocument)}`, logFileName);
        } catch (error) {
          await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error inserting document for element with botId ${element.botId}: ${error.message}`, logFileName);
        }
      }
      return elements;
    } else {
      await CommonMethod.writeNewLog(`${uniqueId} - Data not found`, logFileName);
      return false;
    }
  }

  async getKnowledgeBaseList(botId, options = {}, logFileName = 'storage-file', uniqueId, context) {
    const container = await this._getContainer();
    await CommonMethod.writeNewLog(`${uniqueId} - Starting getKnowledgeBaseList`, logFileName);
    try {
      const perPage = parseInt(options.get('perPage')) || 10;
      const searchTerm = options.get('searchText') || '';
      const searchNumber = isNaN(Number(searchTerm)) ? null : Number(searchTerm);
      const typeFilter = options.get('sourceType') || '';
      let sourceTypes = [];
      if (typeFilter.toLowerCase() === 'website') {
        sourceTypes = ['website'];
      } else if (typeFilter.toLowerCase() === 'sitemap' || typeFilter.toLowerCase() === 'xml') {
        sourceTypes = ['sitemap', 'xml'];
      } else if (typeFilter) {
        sourceTypes = [typeFilter];
      } else {
        sourceTypes = ['file', 'website', 'sitemap', 'questionAndAnswer', 'xml'];
      }
      let pageToken = options.get('lastEvaluatedKey') || null;
      let typeIndex = 0;
      let continuationToken = null;
      if (pageToken) {
        try {
          const parsed = JSON.parse(Buffer.from(pageToken, 'base64').toString());
          typeIndex = parsed.typeIndex || 0;
          continuationToken = parsed.continuationToken || null;
        } catch {
          typeIndex = 0;
          continuationToken = null;
        }
      }
      let items = [];
      let totalCount = 0;
      let hasMoreData = false;
      let nextPageToken = null;
      for (const st of sourceTypes) {
        let countQueryText = 'SELECT VALUE COUNT(1) FROM c WHERE c.botId = @botId AND c.sourceType=@sourceType';
        let countParams = [
          { name: '@botId', value: botId },
          { name: '@sourceType', value: st }
        ];
        if (searchTerm) {
          countQueryText += ' AND (CONTAINS(c.knowledgeBaseName, @searchTerm)';
          countParams.push({ name: '@searchTerm', value: searchTerm });
          if (searchNumber !== null) {
            countQueryText += ` OR c.characterCount=@searchNumber`;
            countParams.push({ name: '@searchNumber', value: searchNumber });
          }
          countQueryText += ` OR c.extention= @extention`;
          countParams.push({ name: '@extention', value: searchTerm.toLowerCase() });
          if (['pending'].includes(searchTerm.toLowerCase())) {
            countQueryText += ` OR c.knowledgeBaseStatus= @searchStaus`;
            countParams.push({ name: '@searchStaus', value: 0 });
          } else if (['trained'].includes(searchTerm.toLowerCase())) {
            countQueryText += ` OR c.knowledgeBaseStatus= @searchStaus`;
            countParams.push({ name: '@searchStaus', value: '1' });
          }
          countQueryText += ')';
        }
        const countQuery = { query: countQueryText, parameters: countParams };
        const countResult = await container.items.query(countQuery).fetchAll();
        totalCount += countResult.resources[0] || 0;
      }
      for (let i = typeIndex; i < sourceTypes.length; i++) {
        const st = sourceTypes[i];
        let dataQueryText = 'SELECT * FROM c WHERE c.botId = @botId AND c.sourceType=@sourceType';
        let dataParams = [
          { name: '@botId', value: botId },
          { name: '@sourceType', value: st }
        ];
        if (searchTerm) {
          dataQueryText += ' AND (CONTAINS(c.knowledgeBaseName, @searchTerm)';
          dataParams.push({ name: '@searchTerm', value: searchTerm });
          if (searchNumber !== null) {
            dataQueryText += ` OR c.characterCount=@searchNumber`;
            dataParams.push({ name: '@searchNumber', value: searchNumber });
          }
          if (['pending'].includes(searchTerm.toLowerCase())) {
            dataQueryText += ` OR c.knowledgeBaseStatus= @searchStaus`;
            dataParams.push({ name: '@searchStaus', value: 0 });
          } else if (['trained'].includes(searchTerm.toLowerCase())) {
            dataQueryText += ` OR c.knowledgeBaseStatus= @searchStaus`;
            dataParams.push({ name: '@searchStaus', value: '1' });
          }
          dataQueryText += ` OR c.extention = @extention)`;
          dataParams.push({ name: '@extention', value: searchTerm.toLowerCase() });
        }
        dataQueryText += ' ORDER BY c.id';
        let queryOptions = { maxItemCount: perPage - items.length };
        if (i === typeIndex && continuationToken) {
          queryOptions.continuationToken = continuationToken;
        }
        let keepPaging = true;
        do {
          const dataQuery = {
            query: dataQueryText,
            parameters: dataParams
          };
          const { resources, continuationToken: nextToken } = await container.items.query(dataQuery, queryOptions).fetchNext();
          items.push(...resources);
          queryOptions.continuationToken = nextToken;
          if (items.length >= perPage) {
            hasMoreData = true;
            nextPageToken = Buffer.from(JSON.stringify({
              typeIndex: i,
              continuationToken: nextToken
            })).toString('base64');
            keepPaging = false;
          } else if (!nextToken) {
            keepPaging = false;
          }
        } while (keepPaging && items.length < perPage);
        if (items.length >= perPage) break;
      }
      await CommonMethod.writeNewLog(`${uniqueId} - Final items count: ${items.length}`, logFileName);
      return {
        data: items,
        totalCount: totalCount,
        page: parseInt(options.pageNo) || 1,
        size: Math.ceil(totalCount / perPage),
        lastEvaluatedKey: nextPageToken,
        hasMoreData: hasMoreData,
      };
    } catch (error) {
      const errMsg = `Error fetching knowledge base list: ${error.message}`;
      await CommonMethod.writeNewLog(`${uniqueId} - ${errMsg}`, logFileName);
      throw error;
    }
  }

  async websiteDataScrape(botId, url, logFileName, uniqueId, context) {
    await CommonMethod.writeNewLog(`${uniqueId} - Starting websiteDataScrape for botId: ${botId} and url: ${url}`, logFileName);
    try {
      const botSettingContainer = await this._getContainer(this.tableBotSetting);
      const botSettingsQuery = { query: 'SELECT c.generalInformation.rank4Or5Exclude FROM c' };
      const { resources } = await botSettingContainer.items.query(botSettingsQuery).fetchAll();
      const data = resources?.[0];
      // let { content, rank } = await Scraper.scrapeWebsite(url, {}, logFileName, true);
      context.log("scraperUrl", scraperUrl);
      let result = await axios.post(scraperUrl, {
                                  url,
                                  options: {},
                                  logFileName,
                                  isRankDetails: true,
                                  uniqueId
                                }, {
                                  headers: {
                                    iperfusion: true
                                  }
                                });
      context.log("retrieved result is ", result.data, typeof result)
      let content = result.data.content;
      let rank = result.data.rank;
      context.log("content", result.content, "rank", result.rank);
      if (data?.rank4Or5Exclude === "false") {
        return content;
      } else if (data?.rank4Or5Exclude === "true" && rank !== '4' && rank !== '5') {
        return content;
      } else {
        let error = new Error('According to the rank details, the content is not valid for scraping.');
        error.isCustom = true;
        throw error;
      }
    } catch (error) {
      throw error;
    }
  }

  async startIngestionJob(uniqueId, context) {
    const logFileName = CommonMethod.getFileNameForLog()?.STORAGE_FILE || 'storage-file';
    if (!this.endpoint || !this.adminKey || !this.indexerName) {
      let error = new Error('Azure AI Search configuration is not set properly.');
      error.isCustom = true;
      await CommonMethod.writeNewLog(`${uniqueId} Azure AI Search configuration is not set properly.`, logFileName);
      throw error;
    }
    const client = new SearchIndexerClient(this.endpoint, new AzureKeyCredential(this.adminKey));
    try {
      await CommonMethod.writeNewLog(`\n Starting runIndexer for ${this.indexerName}`, logFileName);
      await client.runIndexer(this.indexerName);
      await CommonMethod.writeNewLog(`\n Indexer run successfully for ${this.indexerName}`, logFileName);
    } catch (error) {
      await CommonMethod.writeNewLog(`\n ❌ Error running indexer: ${error.message} for ${this.indexerName}`, logFileName);
      throw error;
    }
  }

  async getIndexerStatus(logFileName = 'storage-file', context) {
    if (!this.endpoint || !this.adminKey || !this.indexerName) {
      let error = new Error('Azure AI Search configuration is not set properly.');
      error.isCustom = true;
      await CommonMethod.writeNewLog(`\n ❌ Azure AI Search configuration is not set properly.`, logFileName);
      throw error;
    }
    const client = new SearchIndexerClient(this.endpoint, new AzureKeyCredential(this.adminKey));
    try {
      await CommonMethod.writeNewLog(`\n Starting getIndexerStatus for ${this.indexerName}`, logFileName);
      const status = await client.getIndexerStatus(this.indexerName);
      await CommonMethod.writeNewLog(`\n Indexer status: ${JSON.stringify(status.lastResult)} for ${this.indexerName}`, logFileName);
      return status;
    } catch (error) {
      await CommonMethod.writeNewLog(`\n ❌ Error getting indexer status: ${error.message} for ${this.indexerName}`, logFileName);
      throw error;
    }
  }

  async getIndexerJobStatus(jobId, ingestionTime, logFileName = 'storage-file', uniqueId, context) {
    try {
      const status = await this.getIndexerStatus(logFileName, context);
      const executionHistory = status.executionHistory || [];
      const ingestionDate = new Date(ingestionTime);
      const futureRuns = executionHistory
        .filter(run => run.startTime && new Date(run.startTime) > ingestionDate)
        .map(run => ({ ...run, diffSeconds: (new Date(run.startTime) - ingestionDate) / 1000 }));
      let matchedRun = null;
      if (futureRuns.length > 0) {
        matchedRun = futureRuns.reduce((prev, curr) => prev.diffSeconds < curr.diffSeconds ? prev : curr);
      }
      return matchedRun;
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} Error in getIngestionJobIdStatus: ${error.message}`, logFileName);
      throw error;
    }
  }

  async createIngestionJob(data, logFileName = 'storage-file', uniqueId, context) {
    await CommonMethod.writeNewLog(` ${uniqueId} - Starting createIngestionJob with data: ${JSON.stringify(data)}`, logFileName);
    try {
      context.log("indexerData 2", data)
      const container = await this._getContainer('botIngestionJobKnowledgeBase');
      const { resource: response } = await container.items.create(data);
      await CommonMethod.writeNewLog(`${uniqueId} -  Ingestion job created successfully with response: ${JSON.stringify(response)}`, logFileName);
      return response;
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} -  Error in createIngestionJob: ${error.message}`, logFileName);
      throw error;
    }
  }s

  async bulkUpdateIngestionJobIdKnowledgeBaseStatus(data, updatedData, uniqueId, context) {
    let logFileNameInternal = CommonMethod.getFileNameForLog()?.STORAGE_FILE;
    await CommonMethod.writeNewLog(`${uniqueId} - Starting bulkUpdateIngestionJobIdKnowledgeBaseStatus with status: `, logFileNameInternal);
    try {
      const container = await this._getContainer();
      const updatePromises = data.map(async (item) => {
        let obj = { ...item, ...updatedData };
        await CommonMethod.writeNewLog(`${uniqueId} Preparing item with id: ${item.id} for update`, logFileNameInternal);
        try {
          const { resource: updated } = await container.items.upsert(obj);
          await CommonMethod.writeNewLog(`\n Document updated successfully: ${JSON.stringify(updated)}`, logFileNameInternal);
          return updated;
        } catch (error) {
          await CommonMethod.writeNewLog(`${uniqueId}  Error updating document with id ${item.id}: ${error.message}`, logFileNameInternal);
          return null;
        }
      });
      const results = await Promise.all(updatePromises);
      await CommonMethod.writeNewLog(`\n Bulk update completed successfully. Total updated: ${results.filter(Boolean).length}`, logFileNameInternal);
      return results;
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId}  Error in bulk update: ${error.message}`, logFileNameInternal);
      throw error;
    }
  }

  async SchduleKnowledgeBaseStatusUpdate(uniqueId, context) {
    let logFileNameInternal = CommonMethod.getFileNameForLog()?.STORAGE_FILE;
    await CommonMethod.writeNewLog(`${uniqueId} - Starting knowledge base status update`, logFileNameInternal);
    try {
      // const worker = new Worker('./utills/bakgroundIngestionJobKnoeledgebaseAzure.js');
      // worker.postMessage({ uniqueId: uniqueId });
       ingestionJobHandler(uniqueId, context);
      context.log("Called successfully");
      return { status: 'success', message: 'Knowledge base status update scheduled successfully.' };
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId}  Error in knowledge base status update: ${error.message}`, logFileNameInternal);
      throw error;
    }
  }

  async getIngestionJobKnowledgeBase(uniqueId, context) {
    let logFileNameInternal = CommonMethod.getFileNameForLog()?.STORAGE_FILE;
    await CommonMethod.writeNewLog(`${uniqueId} - Starting getIngestionJobKnowledgeBase for botId:`, logFileNameInternal);
    try {
      const container = await this._getContainer(this.tableBotJobIngestion);
      const querySpec = {
        query: `SELECT * FROM c WHERE c.botId = @botId AND c.status != @statusVal`,
        parameters: [
          { name: '@botId', value: '03495f9a-d794-49f8-9717-bd8d8b9e2e41' },
          { name: '@statusVal', value: 1 }
        ]
      };
      const { resources: allItems } = await container.items.query(querySpec).fetchAll();
      return allItems;
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId}  Error in getIngestionJobKnowledgeBaseStatus: ${error.message}`, logFileNameInternal);
      throw error;
    }
  }

  async getKnowledgeBaseListAndUpdateIngetionStatus(data, status, logFileName = 'storage-file', uniqueId, context) {
    await CommonMethod.writeNewLog(`${uniqueId}  - Starting getKnowledgeBaseListAndUpdateIngetionStatus with data: ${JSON.stringify(data)}`, logFileName);
    try {
      const container = await this._getContainer();
      const querySpec = {
        query: `SELECT * FROM c WHERE c.botId = @botId AND c.ingestionJobId = @ingestionJobId`,
        parameters: [
          { name: '@botId', value: data.botId },
          { name: '@ingestionJobId', value: data.ingestionJobId }
        ]
      };
      const { resources: items } = await container.items.query(querySpec).fetchAll();
      await this.bulkUpdateIngestionJobIdKnowledgeBaseStatus(items, { knowledgeBaseStatus: status }, uniqueId, context);
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId}  Error in getKnowledgeBaseListAndUpdateIngetionStatus: ${error.message}`, logFileName);
      throw error;
    }
  }

  async updateIngestionJobStatus(data, status, logFileName = 'storage-file', uniqueId, context) {
    try {
      const container = await this._getContainer(this.tableBotJobIngestion);
      const updateObject = { ...data, status, updatedAt: new Date().toISOString() };
      const { resource: updated } = await container.items.upsert(updateObject);
      return updated;
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId}  Error in updateIngestionJobStatus: ${error.message}`, logFileName);
      throw error;
    }
  }

  async uploadTextFile(bucketName, fileName, fileContent, logFileName = 'storage-file', uniqueId, context) {
    await CommonMethod.writeNewLog(`${uniqueId} - Starting uploadTextFile for fileName: ${fileName} in bucket (container): ${bucketName}`, logFileName);
    const containerClient = this.blobServiceClient.getContainerClient(bucketName);
    const blockBlobClient = containerClient.getBlockBlobClient(fileName);
    try {
      await blockBlobClient.upload(fileContent, fileContent.length, { blobHTTPHeaders: { blobContentType: 'application/octet-stream' } });
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error uploading file: ${error.message}`, logFileName);
      throw error;
    }
    return blockBlobClient.url;
  }

  async deleteKnowledgeBaseData(bucketName, id, url, partitionKey, queryData, logFileName = 'storage-file', uniqueId, context) {
    await CommonMethod.writeNewLog(`${uniqueId} - Starting deleteKnowledgeBaseData`, logFileName);
    const container = await this._getContainer();
    const containerClient = this.blobServiceClient.getContainerClient(bucketName);
    try {
      const { resource: deletedDocument } = await container.item(id, partitionKey).delete();
      if (url) {
        const blobName = await this._extractBlobNameFromUrl(url);
        const fileName = blobName?.split('/')?.pop();
        const botId = blobName?.split('/')?.slice(-2)?.[0]?.replace('upload_', '');
        if (botId && fileName) {
          const sourceBlobUrl = `${containerClient.url}/${blobName}`;
          const destinationBlobName = `botKnowledgebaseDeleted/upload_${botId}/${fileName}`;
          const destinationBlobClient = containerClient.getBlockBlobClient(destinationBlobName);
          await destinationBlobClient.beginCopyFromURL(sourceBlobUrl);
        }
        const blockBlobClient = containerClient.getBlockBlobClient(blobName);
        await blockBlobClient.delete();
      }
      return deletedDocument;
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error deleting document: ${error.message}`, logFileName);
      throw error;
    }
  }

  async updateKnowledgeBaseData(id, updatedData, partitionKey, bucketName, logFileName = 'storage-file', uniqueId, context) {
    await CommonMethod.writeNewLog(`${uniqueId} - Starting updateKnowledgeBaseData for id: ${id}`, logFileName);
    try {
      const container = await this._getContainer();
      const containerClient = this.blobServiceClient.getContainerClient(bucketName);
      const { resource: document } = await container.item(id, partitionKey).read();
      const updatedDocument = { ...document, ...updatedData, id: id, updatedBy: new Date() };
      const { resource: result } = await container.item(id, partitionKey).replace(updatedDocument);
      const blobName = await this._extractBlobNameFromUrl(document.url);
      const blockBlobClient = containerClient.getBlockBlobClient(blobName);
      await blockBlobClient.delete();
      await this.processUploadedFilesForTraining([{ id: id, botId: partitionKey, knowledgeBaseStatus: 1 }], logFileName, false, uniqueId, context);
      return result;
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error updating document with id ${id}: ${error.message}`, logFileName);
      throw error;
    }
  }

  async processUploadedFilesForTraining(params, logFileName = 'storage-file', isDeleted = false, uniqueId, context) {
    await CommonMethod.writeNewLog(`${uniqueId} - Starting processUploadedFilesForTraining`, logFileName);
    try {
      const worker = new Worker('./utills/backgroundKnowledgeBaseSync.js');
      const data = params.map((item) => {
        let obj = { id: item.id, botId: item.botId, knowledgeBaseStatus: 1 };
        if (isDeleted === true) {
          obj.action = 'delete';
        }
        return obj;
      });
      worker.postMessage({ params: data, Payload: {}, logFileName: logFileName, LAMBDA_URL: this.UPLOADEDFILESFORTRAININGURL, configurationDetails: {} });
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error initializing worker: ${error.message}`, logFileName);
    }
  }

  async getKnowledgeBaseScheduleData(logFileName = 'storage-file', uniqueId, processFn, context) {
    await CommonMethod.writeNewLog(`${uniqueId} - Starting getKnowledgeBaseScheduleData`, logFileName);
    const botSettingContainer = await this._getContainer(this.tableBotSetting);
    const storageContainer = await this._getContainer();
    try {
      const botSettingsQuery = { query: 'SELECT * FROM c' };
      const { resources } = await botSettingContainer.items.query(botSettingsQuery).fetchAll();
      const botData = resources?.[0];
      if (!botData) {
        let error = new Error('Bot data not found');
        error.isCustom = true;
        error.status = 404;
        throw error;
      }
      const types = [
        { type: 'website', sourceType: 'website' },
        { type: 'sitemap', sourceType: 'xml' }
      ];
      const currentComponents = CommonMethod.getCurrentHourUTCDateDayHourMinute();
      const filterFn = (item) => {
        const nextRefreshDate = item.nextRefreshDate;
        if (nextRefreshDate && item?.cronStatus !== 'inprogress') {
          const nextRefreshDateObj = new Date(nextRefreshDate);
          const currentDate = currentComponents?.onlyDate?.toString().padStart(2, '0');
          const nextDate = nextRefreshDateObj.toISOString().split('T')[0]?.split('-')[2]?.padStart(2, '0');
          const currentMonth = currentComponents.month?.toString().padStart(2, '0');
          const nextMonth = nextRefreshDateObj.toISOString().split('T')[0]?.split('-')[1]?.padStart(2, '0');
          const currentYear = currentComponents.year;
          const nextYear = nextRefreshDateObj.toISOString().split('T')[0]?.split('-')[0];
          let isDateMatched = currentDate == nextDate && currentMonth == nextMonth && currentYear == nextYear;
          if (item.frequency === 'hourly') {
            return isDateMatched && "09" === nextRefreshDateObj.getUTCHours().toString().padStart(2, '0');
          } else if (item.frequency === 'daily') {
            return isDateMatched && currentComponents?.hour?.toString().padStart(2, '0') === nextRefreshDateObj.getUTCHours().toString().padStart(2, '0');
          } else if (item.frequency === 'weekly') {
            const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
            const currentDayName = currentComponents.day;
            const nextDayName = days[nextRefreshDateObj.getUTCDay()];
            return isDateMatched && currentDayName === nextDayName && currentComponents?.hour?.toString().padStart(2, '0') === nextRefreshDateObj.getUTCHours().toString().padStart(2, '0');
          } else if (item.frequency === 'monthly') {
            const currentDayOfMonth = currentComponents?.onlyDate?.toString()?.padStart(2, '0');
            const nextDayOfMonth = nextRefreshDateObj?.getUTCDate()?.toString()?.padStart(2, '0');
            return isDateMatched && currentDayOfMonth == nextDayOfMonth && currentComponents?.hour?.toString().padStart(2, '0') === nextRefreshDateObj.getUTCHours().toString().padStart(2, '0');
          }
        }
        return false;
      };
      for (const { type, sourceType } of types) {
        let continuationToken = undefined;
        do {
          const querySpec = {
            query: `SELECT * FROM c WHERE c.botId = @botId AND c.sourceType = @sourceType`,
            parameters: [
              { name: '@botId', value: botData.id },
              { name: '@sourceType', value: sourceType }
            ]
          };
          const { resources: items, continuationToken: nextToken } = await storageContainer.items
            .query(querySpec, { maxItemCount: 5, continuationToken })
            .fetchNext();
          let buffer = (items || []).filter(filterFn);
          while (buffer.length > 0) {
            const chunk = buffer.splice(0, 5);
            await this.bulkUpdateKnowledgeBaseStatus(chunk, 'inprogress', logFileName, uniqueId, context);
            for (const item of chunk) {
              if (processFn) await processFn(item, type);
            }
          }
          continuationToken = nextToken;
        } while (continuationToken);
      }
      await CommonMethod.writeNewLog(`${uniqueId} - getKnowledgeBaseScheduleData completed`, logFileName);
      return true;
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - Error fetching document: ${error?.message}`, logFileName);
      throw error;
    }
  }

  async _fileExistsInDB(dbFileName, data, dbObj, uniqueId, context) {
    try {
      const container = await this._getContainer();
      const querySpec = {
        query: `SELECT * FROM c WHERE c.botId = @botId AND c.sourceType = @sourceType AND CONTAINS(c.url, @dbFileName)`,
        parameters: [
          { name: '@botId', value: dbObj.botId },
          { name: '@sourceType', value: dbObj?.sourceType ? dbObj?.sourceType.toLowerCase() : '' },
          { name: '@dbFileName', value: dbFileName }
        ]
      };
      const { resources } = await container.items.query(querySpec).fetchAll();
      return resources || [];
    } catch (error) {
      throw error;
    }
  }

  async getCrendentials(context) {
    return this.allCredentials;
  }

  async bulkUpdateKnowledgeBaseData(data, logFileName = 'storage-file', uniqueId, context) {
    await CommonMethod.writeNewLog(`${uniqueId} - Starting bulkUpdateKnowledgeBaseData`, logFileName);
    try {
      const container = await this._getContainer();
      const results = [];
      for (const item of data) {
        let obj = { ...item };
        let hour = item?.time?.split(':')?.[0];
        if (item?.frequency === 'hourly') {
          obj.nextRefreshDate = CommonMethod.getNextHourlyDateUTCForEveryHour();
          obj.lastRefreshDate = item.nextRefreshDate;
        } else if (item?.frequency === 'daily') {
          obj.nextRefreshDate = CommonMethod.getNextSameUtcHourDateUTCForEveryDay();
          obj.lastRefreshDate = item.nextRefreshDate;
        } else if (item?.frequency === 'weekly') {
          obj.nextRefreshDate = CommonMethod.getNextDayAtHourUTCForEveryWeek(item.day, hour);
          obj.lastRefreshDate = item.nextRefreshDate;
        } else if (item?.frequency === 'monthly') {
          obj.nextRefreshDate = CommonMethod.getNextMonthAtDateAndHourUTCForEveryMonth(item.date, hour);
          obj.lastRefreshDate = item.nextRefreshDate;
        }
        obj.updatedBy = new Date().toISOString();
        obj.cronStatus = 'completed';
        const { resource: result } = await container.items.upsert(obj);
        results.push(result);
      }
      return results;
    } catch (error) {
      throw error;
    }
  }

  async changeExposeSource(id, updatedData, partitionKey, logFileName = 'storage-file', uniqueId, context) {
    await CommonMethod.writeNewLog(`${uniqueId} - Starting changeExposeSource for id: ${id}`, logFileName);
    try {
      const container = await this._getContainer();
      const { resource: document } = await container.item(id, partitionKey).read();
      const updatedDocument = { ...document, ...updatedData, id: id, updatedBy: new Date() };
      const { resource: result } = await container.item(id, partitionKey).replace(updatedDocument);
      return result;
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in changeExposeSource for id ${id}: ${error.message}`, logFileName);
      throw error;
    }
  }

  async _fileExistsInDBKnowledgebaseName(dbFileName, data, dbObj, uniqueId, context) {
    try {
      const container = await this._getContainer();
      const querySpec = {
        query: `SELECT * FROM c WHERE c.botId = @botId AND UPPER(c.sourceType) = @sourceType AND c.knowledgeBaseName = @knowledgeBaseName`,
        parameters: [
          { name: '@botId', value: dbObj.botId },
          { name: '@sourceType', value: dbObj?.sourceType ? dbObj.sourceType.toUpperCase() : '' },
          { name: '@knowledgeBaseName', value: dbFileName.trim() }
        ]
      };
      const { resources: items } = await container.items.query(querySpec).fetchAll();
      return items || [];
    } catch (error) {
      throw error;
    }
  }

  async bulkUpdateKnowledgeBaseStatus(data, status, logFileName = 'storage-file', uniqueId, context) {
    await CommonMethod.writeNewLog(`${uniqueId} - Starting bulkUpdateKnowledgeBaseStatus with status: ${status}`, logFileName);
    const container = await this._getContainer();
    const results = [];
    try {
      for (const item of data) {
        const updatedItem = { ...item, cronStatus: status, updatedBy: new Date().toISOString() };
        const { resource: result } = await container.item(item.id, item.botId).replace(updatedItem);
        results.push(result);
      }
      return results;
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - Error in bulk update: ${error.message}`, logFileName);
      throw error;
    }
  }

  async getKnowledgeBaseListJobIdNullAndUpdateIngetionStatus(uniqueId, status = 0, context) {

    const logFileName = CommonMethod.getFileNameForLog()?.STORAGE_FILE;
    let totalProcessed = 0;
    let jobId = '';
    const botId = '03495f9a-d794-49f8-9717-bd8d8b9e2e41';
    const container = await this._getContainer();

    try {
      let continuationToken = undefined;
      let batchSize = 50;
      let indexerStartTime = null;
      do {
        const querySpec = {
          query: 'SELECT * FROM c WHERE c.botId = @botId AND (NOT IS_DEFINED(c.ingestionJobId) OR c.ingestionJobId = null)',
          parameters: [{ name: '@botId', value: botId }]
        };
        const { resources, continuationToken: nextToken } = await container.items
          .query(querySpec, { maxItemCount: batchSize, continuationToken })
          .fetchNext();
        if (resources.length > 0) {
          if (!jobId) jobId = require('uuid').v4().split('-')[0];
          await this.startIngestionJob(uniqueId, context);
          indexerStartTime = new Date().toISOString();
          for (const doc of resources) {
            const patchOps = [
              { op: 'set', path: '/ingestionJobId', value: jobId },
            ];
            await container.item(doc.id, doc.botId).patch(patchOps);
          }
          totalProcessed += resources.length;
        }
        continuationToken = nextToken;
      } while (continuationToken);
      if (totalProcessed > 0) {
        const indexerData = {
          status: 0,
          ingestionJobId: jobId,
          ingestionTime: new Date().toISOString(),
          noOfDocuments: totalProcessed,
          botId: botId,
          startTime: indexerStartTime
        };
        await this.createIngestionJob(indexerData, logFileName, uniqueId, context);
      }
      return true;
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - Error in getKnowledgeBaseListJobIdNullAndUpdateIngestionStatusAzure - ${error.message}`, logFileName);
      return false;
    }
  }
}

module.exports = AzureStorageProvider;
