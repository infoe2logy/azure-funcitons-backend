const AzureHistoryProvider = require('../providers/azure/history-provider');
// const AWSHistoryProvider = require('../providers/aws/history-provider');
const { getSecretValueCredentialOfAzure } = require('../utills/common-method');
// const { getSecretValueCredentialOfAws } = require('../utills/common-method');

class HistoryService {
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
        context.log("Initializing Azure provider...");
        this.AZURE_CREDENTIALS = await getSecretValueCredentialOfAzure(context);
        return new AzureHistoryProvider(this.AZURE_CREDENTIALS);
      // case 'aws':
      //   this.AWS_CREDENTIALS = await getSecretValueCredentialOfAws(context);
      //   return new AWSHistoryProvider(this.AWS_CREDENTIALS);
      default:
        throw new Error('Invalid DB provider specified in INFRA_PROVIDER');
    }
  }

  async getConversationHistory(id, pageNo, perPage, searchQuery, logFileName, uniqueId, context, lastEvaluatedKey) {
    await this.initialize(context);
    return this.provider.getConversationHistory(id, pageNo, perPage, searchQuery, logFileName, uniqueId, context, lastEvaluatedKey);
  }

  async getUserMessages(id, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.getUserMessages(id, logFileName, uniqueId, context);
  }

  async exportUserMessages(id, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.exportUserMessages(id, logFileName, uniqueId, context);
  }

  async deleteConversationHistory(data, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.deleteConversationHistory(data, logFileName, uniqueId, context);
  }
}

const instance = new HistoryService();
module.exports = instance;
