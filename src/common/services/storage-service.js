const AzureStorageProvider = require('../providers/azure/storage-provider');
// const AWSStorageProvider = require('../providers/aws/storage-provider');
const { /*getSecretValueCredentialOfAws,*/ base64Decode, getSecretValueCredentialOfAzure, base64Encode } = require('../utills/common-method');
const CommonMethod = require('../utills/common-method');

class StorageService {
  constructor() {
    this.provider = null;
    // this.AWS_CREDENTIALS = {};
    this.AZURE_CREDENTIALS = {};
  }

  async initialize(context) {
    if (!this.provider) {
      this.provider = await this._initializeProvider(context);
    }
  }

  async _initializeProvider(context) {
    switch ((process.env.INFRA_PROVIDER || 'azure').toLowerCase()) {
      case 'azure':
        this.AZURE_CREDENTIALS = await getSecretValueCredentialOfAzure(context);
        return new AzureStorageProvider(this.AZURE_CREDENTIALS);
      // case 'aws':
      //   this.AWS_CREDENTIALS = await getSecretValueCredentialOfAws(context);
      //   return new AWSStorageProvider(
      //     {
      //       region: this.AWS_CREDENTIALS?.AWS_REGION,
      //       accessKeyId: this.AWS_CREDENTIALS.AWS_ACCESS_KEY_ID,
      //       secretAccessKey: this.AWS_CREDENTIALS.AWS_SECRET_ACCESS_KEY
      //     },
      //     {
      //       TABLE_KNOWLEDGE_BASE: this.AWS_CREDENTIALS.TABLE_KNOWLEDGE_BASE,
      //       PROCESSED_FILES_TABLE: this.AWS_CREDENTIALS.PROCESSED_FILES_TABLE
      //     },
      //     {
      //       DATASOURCE_ID: this.AWS_CREDENTIALS.DATASOURCE_ID,
      //       KB_ID: this.AWS_CREDENTIALS.KB_ID,
      //       STORAGE_BUCKET_KNOWLEDGE_BASE: this.AWS_CREDENTIALS.STORAGE_BUCKET_KNOWLEDGE_BASE,
      //       SQS_QUEUE_URL: this.AWS_CREDENTIALS.SQS_QUEUE_URL,
      //       DEV_MINILEX_KNOWLEDGEBASE_LAMBDA_URL: this.AWS_CREDENTIALS.DEV_MINILEX_KNOWLEDGEBASE_LAMBDA,
      //     },
      //     this.AWS_CREDENTIALS
      //   );
      default:
        throw new Error('Invalid cloud provider specified in INFRA_PROVIDER');
    }
  }

  async uploadFiles(fileNames, fileBuffers, botId, names, logFileName, uniqueId, context) {
    await this.initialize(context);
    let filePaths = [];
    try {
      for (let index = 0; index < fileNames.length; index++) {
        const timestamp = Date.now();
        const fileExt = fileNames[index].split('.').pop();
        let name = names[index] || fileNames[index];
        const encodedStr = name ? await base64Encode(name) : Math.random()?.toString(36)?.substring(2, 8);
        const filePath = `botKnowledgebase/upload_${botId}/${timestamp}_${encodedStr}.${fileExt}`;
        await CommonMethod.writeNewLog(` - ${uniqueId} - filePath: ${filePath}`, logFileName);
        filePaths.push(filePath);
      }
      const publicUrls = await this.provider.uploadFiles(
        process.env?.INFRA_PROVIDER?.toLowerCase() === 'aws'
          ? this.AWS_CREDENTIALS.STORAGE_BUCKET_KNOWLEDGE_BASE
          : this.AZURE_CREDENTIALS.STORAGEBUCKET,
        filePaths,
        fileBuffers,
        logFileName,
        uniqueId, 
        context
      );
      return publicUrls;
    } catch (error) {
      console.error('File upload failed:', error);
      throw error;
    } finally {
      filePaths = null;
      fileNames = null;
      fileBuffers = null;
      names = null;
      botId = null;
      logFileName = null;
      uniqueId = null;
    }
  }

  async createManyKnowledge(data, logFileName, uniqueId, context) {
    await this.initialize(context);
    try {
      const createdDocuments = await this.provider.createManyKnowledge(data, logFileName, uniqueId, context);
      return createdDocuments;
    } finally {
      data = null;
      logFileName = null;
      uniqueId = null;
    }
  }

  async getKnowledgeBaseList(botId, options, logFileName, uniqueId, context) {
    await this.initialize(context);
    await CommonMethod.writeNewLog(` - ${uniqueId} - Call function - getKnowledgeBaseList`, logFileName);
    const data = await this.provider.getKnowledgeBaseList(botId, options, logFileName, uniqueId, context);
    await CommonMethod.writeNewLog(` - ${uniqueId} - response getKnowledgeBaseList function - ${JSON.stringify(data)}`, logFileName);
    return data;
  }

  async websiteDataScrape(botId, url, logFileName, uniqueId, context) {
    await this.initialize(context);
    const data = await this.provider.websiteDataScrape(botId, url, logFileName, uniqueId, context);
    return data;
  }

  async uploadTextFile(Content, botId, url, isUpdate = false, logFileName, uniqueId, context) {
    await this.initialize(context);
    const timestamp = Date.now();
    const encodedUrl = url ? await base64Encode(url) : Math.random()?.toString(36)?.substring(2, 8);
    let updatedUrl = '';
    if (isUpdate) {
      const parts = url.split('/');
      const last5 = parts.slice(-5);
      updatedUrl = last5.join('/');
    }
    const fileName = isUpdate ? updatedUrl : `botKnowledgebase/upload_${botId}/${timestamp}_${encodedUrl}.txt`;
    const publicUrl = await this.provider.uploadTextFile(
      process.env.INFRA_PROVIDER.toLowerCase() === 'aws'
        ? this.AWS_CREDENTIALS.STORAGE_BUCKET_KNOWLEDGE_BASE
        : this.AZURE_CREDENTIALS.STORAGEBUCKET,
      fileName,
      Content,
      logFileName,
      uniqueId
    );
    return publicUrl;
  }

  async deleteKnowledgeBaseData(id, url, partitionKey, queryData, logFileName, uniqueId, context) {
    await this.initialize(context);
    const deletedDocument = await this.provider.deleteKnowledgeBaseData(
      process.env.INFRA_PROVIDER.toLowerCase() === 'aws'
        ? this.AWS_CREDENTIALS.STORAGE_BUCKET_KNOWLEDGE_BASE
        : this.AZURE_CREDENTIALS.STORAGEBUCKET,
      id,
      url,
      partitionKey,
      queryData,
      logFileName,
      uniqueId,
      context
    );
    return deletedDocument;
  }

  async updateKnowledgeBaseData(id, updatedData, partitionKey, logFileName, uniqueId, context) {
    await this.initialize(context);
    const data = await this.provider.updateKnowledgeBaseData(
      id,
      updatedData,
      partitionKey,
      process.env.INFRA_PROVIDER.toLowerCase() === 'aws'
        ? this.AWS_CREDENTIALS.STORAGE_BUCKET_KNOWLEDGE_BASE
        : this.AZURE_CREDENTIALS.STORAGEBUCKET,
      logFileName,
      uniqueId
    );
    return data;
  }

  async processUploadedFilesForTraining(parameters, logFileName, isDeleted,  uniqueId, context) {
    await this.initialize(context);
    const data = await this.provider.processUploadedFilesForTraining(parameters, logFileName, isDeleted, uniqueId, context);
    return data;
  }

  async getKnowledgeBaseScheduleData(logFileName, uniqueId, callbackFunction, context) {
    await this.initialize(context);
    const data = await this.provider.getKnowledgeBaseScheduleData(logFileName, uniqueId, callbackFunction, context);
    return data;
  }

  async bulkUpdateKnowledgeBaseData(data, logFileName, uniqueId, context) {
    await this.initialize(context);
    const updatedDocuments = await this.provider.bulkUpdateKnowledgeBaseData(data, logFileName, uniqueId);
    return updatedDocuments;
  }

  async changeExposeSource(id, updatedData, partitionKey, logFileName, uniqueId, context) {
    await this.initialize(context);
    const updatedDocuments = await this.provider.changeExposeSource(id, updatedData, partitionKey, logFileName, uniqueId, context);
    return updatedDocuments;
  }

  async extractAndProcessZipFromUrl(zipUrl, allData, dbObj, logFileName, uniqueId, context) {
    await this.initialize(context);
    let bucketName = process.env.INFRA_PROVIDER.toLowerCase() === 'aws'
      ? this.AWS_CREDENTIALS.STORAGE_BUCKET_KNOWLEDGE_BASE
      : this.AZURE_CREDENTIALS.STORAGEBUCKET;
    const data = await this.provider.extractAndProcessZipFromUrl(zipUrl, { ...allData, bucketName }, dbObj, logFileName, uniqueId);
    return data;
  }

  async _fileExistsInDB(dbFileName, data, dbObj, uniqueId, context) {
    await this.initialize(context);
    const exists = await this.provider._fileExistsInDB(dbFileName, data, dbObj, uniqueId);
    return exists;
  }

  async bulkUpdateKnowledgeBaseStatus(data, status, logFileName, uniqueId, context) {
    await this.initialize(context);
    const updatedDocuments = await this.provider.bulkUpdateKnowledgeBaseStatus(data, status, logFileName, uniqueId);
    return updatedDocuments;
  }

  async getProcessedDocuments(kb_id, ds_id, job_id, logFileName, context) {
    await this.initialize(context);
    const processedDocs = await this.provider.getProcessedDocuments(kb_id, ds_id, job_id, logFileName);
    return processedDocs;
  }

  async startIngestionJob(uniqueId, context) {
    await this.initialize(context);
    const response = await this.provider.startIngestionJob(uniqueId);
    return response;
  }

  async SchduleKnowledgeBaseStatusUpdate(uniqueId, context) {
    await this.initialize(context);
    let logFileName = CommonMethod.getFileNameForLog()['STORAGE_FILE'];
    await CommonMethod.writeNewLog(`\n ${uniqueId} - inside services Starting SchduleKnowledgeBaseStatusUpdate`, logFileName);
    const response = await this.provider.SchduleKnowledgeBaseStatusUpdate(uniqueId, context);
    return response;
  }

  async createIngestionJob(data, logFileName, uniqueId, context) {
    await this.initialize(context);
    const response = await this.provider.createIngestionJob(data, logFileName, uniqueId, context);
    return response;
  }

  async bulkUpdateIngestionJobIdKnowledgeBaseStatus(data, updatedData, logFileName, uniqueId, context) {
    await this.initialize(context);
    const response = await this.provider.bulkUpdateIngestionJobIdKnowledgeBaseStatus(data, updatedData, logFileName, uniqueId);
    return response;
  }

  async getIngestionJobKnowledgeBase(uniqueId, context) {
    await this.initialize(context);
    const response = await this.provider.getIngestionJobKnowledgeBase(uniqueId);
    return response;
  }

  async getIngestionJobIdStatus(jobId, logFileName, uniqueId, context) {
    await this.initialize(context);
    const response = await this.provider.getIngestionJobIdStatus(jobId, logFileName, uniqueId);
    return response;
  }

  async updateIngestionJobStatus(data, status, logFileName, uniqueId, context) {
    await this.initialize(context);
    context.log("i am called from storage service for updateIngestionJobStatus");
    const response = await this.provider.updateIngestionJobStatus(data, status, logFileName, uniqueId, context);
    return response;
  }

  async getIndexerJobStatus(jobId, ingestionTime, logFileName, uniqueId, context) {
    await this.initialize(context);
    const response = await this.provider.getIndexerJobStatus(jobId, ingestionTime, logFileName, uniqueId);
    return response;
  }

  async getKnowledgeBaseListAndUpdateIngetionStatus(jobId, status, logFileName, uniqueId, context) {
    await this.initialize(context);
    const response = await this.provider.getKnowledgeBaseListAndUpdateIngetionStatus(jobId, status, logFileName, uniqueId);
    return response;
  }

  async getCrendentials(context) {
    await this.initialize(context);
    return this.provider.getCrendentials();
  }

  async getKnowledgeBaseListJobIdNullAndUpdateIngetionStatus(uniqueId, status, context) {
    context.log("i am called from storage service");
    await this.initialize(context);
    const response = await this.provider.getKnowledgeBaseListJobIdNullAndUpdateIngetionStatus(uniqueId, status, context);
    return response;
  }

  async scriptExecuteUpdateAllDocs(context) {
    await this.initialize(context);
    const response = await this.provider.scriptExecuteUpdateAllDocs();
    return response;
  }

  async _fileExistsInDBKnowledgebaseName(dbFileName, data, dbObj, uniqueId, context) {
    await this.initialize(context);
    const response = await this.provider._fileExistsInDBKnowledgebaseName(dbFileName, data, dbObj, uniqueId, context);
    return response;
  }
}

const instance = new StorageService();
module.exports = instance;
