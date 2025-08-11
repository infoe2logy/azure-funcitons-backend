
class StorageProvider {
    
    // Upload a files to cloud storage
    async uploadFiles(bucketName, filePath, fileBuffer) {
     
    }

    // create multiple knowledge base
    async createManyKnowledge(data) {
     
    }

    // get KnowledgeBase List
    async getKnowledgeBaseList(botId,options) {
     
    }
    
    // Wesite data scrape from url
    async websiteDataScrape(botId,url) {
     
    }

    // Upload file text file from respective cloud storage
    async uploadTextFile(bucketName, fileName,Content) {
      
    }

    // Remove Knowledge base data based on id
    async deleteKnowledgeBaseData(bucketName,id, url, partitionKey) {

    }

    async updateKnowledgeBaseData(id,updatedData,partitionKey,bucketName) {

    }

    async processUploadedFilesForTraining(dataObj) {
      
    }
    async getKnowledgeBaseScheduleData(dataObj) {
      
    }

    async bulkUpdateKnowledgeBaseData(data) {  }

    async changeExposeSource(id, updatedData, partitionKey) {}

    async extractAndProcessZipFromUrl(zipUrl, allData, dbObj) {}

    async _fileExistsInDB(dbFileName,data,dbObj) {
      // Check if file exists in the database
    }

    async bulkUpdateKnowledgeBaseStatus(data, status) {
      // Bulk update knowledge base status
    }

    async getProcessedDocuments(kb_id, ds_id, job_id) {}
   async startIngestionJob(KB_ID, DATASOURCE_ID) {
     
    }

    async runIndexer(){}

    async getIndexerStatus() {}

    async getIndexerJobStatus() {}

    async SchduleKnowledgeBaseStatusUpdate() {
     
    }

    async createIngestionJob(data) {
      // Create a new ingestion job
    }

    async bulkUpdateIngestionJobIdKnowledgeBaseStatus(data, status) {
    }

    async getIngestionJobKnowledgeBase(){
      
    }

    async getKnowledgeBaseListAndUpdateIngetionStatus(ingestionJobId, logFileName) {
      // Get the status of an ingestion job
    }
    
    async updateIngestionJobStatus() {}

    async getIngestionJobIdStatus(ingestionJobId, logFileName, uniqueId) {
      // Get the status of an ingestion job by its ID
    }

    async _fileExistsInDBKnowledgebaseName(){}
    async getCrendentials(){}

    async getKnowledgeBaseListJobIdNullAndUpdateIngetionStatus(uniqueId,status){}

    async scriptExecuteUpdateAllDocs(){}
    
  }
  
  module.exports = StorageProvider;