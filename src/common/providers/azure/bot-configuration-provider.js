const { CosmosClient } = require('@azure/cosmos');
const { BlobServiceClient } = require('@azure/storage-blob');
const DataProvider = require('../../interfaces/bot-configuration-provider');
const CommonMethod = require('../../utills/common-method');

class AzureDataProvider extends DataProvider {
  constructor(AZURE_CREDENTIALS) {
    super();
    this.blobServiceClient = BlobServiceClient.fromConnectionString(AZURE_CREDENTIALS.AZURESTORAGECONNECTIONSTRING);
    this.client = new CosmosClient(AZURE_CREDENTIALS.AZURECOSMOSCONNECTIONSTRING);
    this.databaseName = AZURE_CREDENTIALS.AZURECOSMOSDBNAME || 'chatbot';
    this.containerName = AZURE_CREDENTIALS.TABLEBOTSETTING;
  }

  // get container details
  async _getContainer() {
    const database = this.client.database(this.databaseName);
    const container = database.container(this.containerName);
    try {
      await container.read();
    } catch (error) {
      if (error.code !== 404) {
        throw error;
      }
    }
    return container;
  }

  // Get general and botsetting details
  async getConfigurationDetails(id, logFileName, uniqueId, context) {
    const container = await this._getContainer();
    try {
      const querySpec = {
        query: 'SELECT * FROM c WHERE c.id = @id',
        parameters: [{ name: '@id', value: id }]
      };
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Prepared querySpec: ${JSON.stringify(querySpec)}`,
        logFileName
      );
      const { resources } = await container.items.query(querySpec).fetchAll();
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Fetched ${resources ? resources.length : 0} record(s).`,
        logFileName
      );
      return resources?.[0] || {};
    } catch (error) {
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Error in getConfigurationDetails for id: ${id} - ${error.message}`,
        logFileName
      );
      throw error;
    }
  }

  // Update configuration details
  async updateConfigurationDetails(id, data, logFileName = 'bot-configuration-update', uniqueId, context) {


    context.log("updateConfigurationDetails data", data);

    try {
      const container = await this._getContainer();
      const patchOperations = [];
      let objKeys = Object.keys(data);
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Data keys to update: ${JSON.stringify(objKeys)}`,
        logFileName
      );
      for (const field of objKeys) {
        if (data[field] !== null && typeof data[field] === 'object' && !Array.isArray(data[field])) {
          let subKeys = Object.keys(data[field]);
          await CommonMethod.writeNewLog(
            `\n Process ID - ${uniqueId} - Processing complex field: ${field}, subKeys: ${JSON.stringify(subKeys)}`,
            logFileName
          );
          for (const subKey of subKeys) {
            patchOperations.push({
              op: 'set',
              path: `/${field}/${subKey}`,
              value: data?.[field]?.[subKey]
            });
          }
        } else if (data[field] != '') {
          patchOperations.push({
            op: 'set',
            path: `/${field}`,
            value: data[field]
          });
        }
      }
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Total patch operations: ${patchOperations.length}`,
        logFileName
      );
      const MAX_OPERATIONS_PER_REQUEST = 10;
      const chunks = this.chunkArray(patchOperations, MAX_OPERATIONS_PER_REQUEST);
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Patch operations divided into ${chunks.length} chunk(s).`,
        logFileName
      );
      for (let i = 0; i < chunks.length; i++) {
        const patchOperationData = chunks[i];
        try {
          await container.item(id).patch(patchOperationData);
          await CommonMethod.writeNewLog(
            `\n Process ID - ${uniqueId} - Batch ${i + 1} applied successfully.`,
            logFileName
          );
        } catch (err) {
          await CommonMethod.writeNewLog(
            `\n Process ID - ${uniqueId} - Error applying batch ${i + 1}: ${err.message}`,
            logFileName
          );
        }
      }
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Successfully updated configuration details for id: ${id}`,
        logFileName
      );
      return true;
    } catch (error) {
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Error in updateConfigurationDetails for id: ${id} - ${error.message}`,
        logFileName
      );
      throw error;
    }
  }

  // Upload file to Azure Blob Storage
  async uploadFile(bucketName, filePath, fileBuffer, logFileName = 'bot-file', uniqueId, context) {
    try {
      const containerClient = this.blobServiceClient.getContainerClient(bucketName);
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Container client for bucket "${bucketName}" retrieved.`,
        logFileName
      );
      await containerClient.createIfNotExists();
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Container ensured to exist.`,
        logFileName
      );
      const blockBlobClient = containerClient.getBlockBlobClient(filePath);
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - BlockBlobClient created for filePath: ${filePath}`,
        logFileName
      );
      await blockBlobClient.upload(fileBuffer, fileBuffer.length);
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - File uploaded successfully.`,
        logFileName
      );
      const url = blockBlobClient.url;
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Returning public URL: ${url}`,
        logFileName
      );
      return url;
    } catch (error) {
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Error in uploadFile for bucket: ${bucketName}, filePath: ${filePath} - ${error.message}`,
        logFileName
      );
      throw error;
    }
  }

  chunkArray(array, chunkSize) {
    const result = [];
    for (let i = 0; i < array.length; i += chunkSize) {
      result.push(array.slice(i, i + chunkSize));
    }
    return result;
  }

  // Delete file from Azure Blob Storage
  async deleteFile(bucketName, fileName, logFileName = 'bot-file', uniqueId, context) {
    try {
      const containerClient = this.blobServiceClient.getContainerClient(bucketName);
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Container client for bucket "${bucketName}" retrieved.`,
        logFileName
      );
      let blockBlobClient = containerClient.getBlockBlobClient(fileName);
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - BlockBlobClient created for fileName: ${fileName}`,
        logFileName
      );
      await blockBlobClient.delete();
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - File deleted successfully from bucket: ${bucketName}, fileName: ${fileName}`,
        logFileName
      );
      return true;
    } catch (error) {
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Error in deleteFile for bucket: ${bucketName}, fileName: ${fileName} - ${error.message}`,
        logFileName
      );
      throw error;
    }
  }
}

module.exports = AzureDataProvider;
