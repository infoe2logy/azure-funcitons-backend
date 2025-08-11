
const AzureLeadsProvider = require('../providers/azure/leads-provider');
// const AWSLeadsProvider = require('../providers/aws/leads-provider');
const { getSecretValueCredentialOfAzure } = require('../utills/common-method');
// const { getSecretValueCredentialOfAws } = require('../utills/common-method');

class LeadsService {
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
        return new AzureLeadsProvider(this.AZURE_CREDENTIALS);
      // case 'aws':
      //   this.AWS_CREDENTIALS = await getSecretValueCredentialOfAws(context);
      //   return new AWSLeadsProvider(this.AWS_CREDENTIALS);
      default:
        throw new Error('Invalid DB provider specified in INFRA_PROVIDER');
    }
  }

  async getLeads(id, pageNo, perPage, searchQuery, logFileName, uniqueId, context, lastEvaluatedKey ) {
    context.log("step-2")
    await this.initialize(context);
    return this.provider.getLeads(id, pageNo, perPage, searchQuery, logFileName, uniqueId, context, lastEvaluatedKey);
  }

  async exportLeads(id, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.exportLeads(id, logFileName, uniqueId, context);
  }

  async deleteLead(data, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.deleteLead(data, logFileName, uniqueId, context);
  }
}

const instance = new LeadsService();
module.exports = instance;
