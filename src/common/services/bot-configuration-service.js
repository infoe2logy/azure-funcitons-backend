// const AWSBotConfigurationProvider = require('../providers/aws/bot-configuration-provider');
const AzureBotConfigurationProvider = require('../providers/azure/bot-configuration-provider');
// const { getSecretValueCredentialOfAws } = require('../utills/common-method');
const { getSecretValueCredentialOfAzure } = require('../utills/common-method');
const CommonMethod = require('../utills/common-method');

class BotConfigurationService {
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
    const providerEnv = (process.env.INFRA_PROVIDER || 'azure').toLowerCase();
    switch (providerEnv) {
      case 'azure':
        this.AZURE_CREDENTIALS = await getSecretValueCredentialOfAzure(context);
        return new AzureBotConfigurationProvider(this.AZURE_CREDENTIALS);
      // case 'aws':
      //   this.AWS_CREDENTIALS = await getSecretValueCredentialOfAws(context);
      //   return new AWSBotConfigurationProvider(
      //     this.AWS_CREDENTIALS.AWS_REGION,
      //     {
      //       accessKeyId: this.AWS_CREDENTIALS.AWS_ACCESS_KEY_ID,
      //       secretAccessKey: this.AWS_CREDENTIALS.AWS_SECRET_ACCESS_KEY
      //     },
      //     this.AWS_CREDENTIALS.TABLE_BOT_SETTING,
      //     this.AWS_CREDENTIALS
      //   );
      default:
        throw new Error('Invalid DB provider specified in INFRA_PROVIDER');
    }
  }

  async getConfigurationDetails(id, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.getConfigurationDetails(id, logFileName, uniqueId, context);
  }

  async updateConfigurationDetails(id, data, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.updateConfigurationDetails(id, data, logFileName, uniqueId, context);
  }

  async uploadFile(fileName, fileBuffer, id, logFileName, uniqueId, context) {
    
    try {
      await this.initialize(context);
      const timestamp = Date.now();
      const fileExt = fileName.split('.').pop();
      const filePath = `botSettings/upload_${id}/logo-${timestamp}-${Math.random().toString(36).substring(2, 8)}.${fileExt}`;
      // const bucket = (process.env.INFRA_PROVIDER || 'azure').toLowerCase() === 'aws'
      //   ? this.AWS_CREDENTIALS.STORAGE_BUCKET_BOT_SETTING
      //   : this.AZURE_CREDENTIALS.STORAGEBUCKET;
      const bucket = this.AZURE_CREDENTIALS.STORAGEBUCKET;
      const publicUrl = await this.provider.uploadFile(
        bucket,
        filePath,
        fileBuffer,
        logFileName,
        uniqueId,
        context
      );
      return publicUrl;
    } catch (error) {
      console.error('File upload failed:', error);
      throw error;
    }
  }

  async deleteFile(fileName, logFileName, uniqueId, context) {
    try {
      await this.initialize(context);
      // const bucket = (process.env.INFRA_PROVIDER || 'azure').toLowerCase() === 'aws'
      //   ? this.AWS_CREDENTIALS.STORAGE_BUCKET_BOT_SETTING
      //   : this.AZURE_CREDENTIALS.STORAGEBUCKET;
      const bucket = this.AZURE_CREDENTIALS.STORAGEBUCKET;
      await this.provider.deleteFile(
        bucket,
        fileName,
        logFileName,
        uniqueId,
        context
      );
    } catch (error) {
      console.error('File delete failed:', error);
      throw error;
    }
  }

  async getModelAPIKey(params, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.getModelAPIKey(params, logFileName, uniqueId, context);
  }
}

const instance = new BotConfigurationService();
module.exports = instance;
