const AzureDashboardProvider = require('../providers/azure/dashboard-provider');
// const AwsDashboardProvider = require('../providers/aws/dashboard-provider');
const { getSecretValueCredentialOfAzure } = require('../utills/common-method');
// const { getSecretValueCredentialOfAws } = require('../utills/common-method');

class DashboardService {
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
        // return this.AZURE_CREDENTIALS;
        return new AzureDashboardProvider(this.AZURE_CREDENTIALS);
      // case 'aws':
      //   this.AWS_CREDENTIALS = await getSecretValueCredentialOfAws();
      //   return new AwsDashboardProvider(this.AWS_CREDENTIALS);
      default:
        throw new Error('Invalid DB provider specified in INFRA_PROVIDER');
    }
  }

  

  async getDashboardData(data, fileName, uniqueId, context) {
    context.log("Fetching dashboard data...");
    await this.initialize(context);
    return this.provider.getDashboardData(data, fileName, uniqueId, context);
  }
}

const instance = new DashboardService();
module.exports = instance;