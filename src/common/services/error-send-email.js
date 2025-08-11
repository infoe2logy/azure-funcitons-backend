// const AWSHistoryProvider = require('../providers/aws/error-send-email-provider');
const AzureHistoryProvider = require('../providers/azure/error-send-email-provider');
const {getSecretValueCredentialOfAzure} = require('../utills/common-method');
// const {getSecretValueCredentialOfAws} = require('../utills/common-method');

class ErrorSendEmailService {
  constructor(provider) {
    this.provider = null;
    // this.AWS_CEDENTIALS = {}
    this.AZURE_CREDENTIALS = {}
  }
  async initialize(context) {
    // Ensure the provider is initialized only once
    if (!this.provider) {
      this.provider = await this._initializeProvider(context);
    }
  }

  async _initializeProvider(context) {
    // Only Azure supported in this file
    this.AZURE_CREDENTIALS = await getSecretValueCredentialOfAzure(context);
    return new AzureHistoryProvider(this.AZURE_CREDENTIALS);
    // switch (process.env.INFRA_PROVIDER.toLowerCase()) {
    //   case 'azure':
    //     this.AZURE_CREDENTIALS = await getSecretValueCredentialOfAzure()
    //     return new AzureHistoryProvider(this.AZURE_CREDENTIALS);
    //   case 'aws':
    //     this.AWS_CEDENTIALS = await getSecretValueCredentialOfAws()
    //     return new AWSHistoryProvider(this.AWS_CEDENTIALS);
    //   default:
    //     throw new Error('Invalid DB provider specified in INFRA_PROVIDER');
    // }
  }

  async sendEmailToDev(error,request, context) {
    context.log("i am called from error-send-email.js");
    await this.initialize(context)
    return this.provider.sendEmailToDev(error,request, context);
  }
  async sendEmailToDevForKnowledgeBaseTraningStatus(data, uniqueId, context) {
    await this.initialize(context)
    return this.provider.sendEmailToDevForKnowledgeBaseTraningStatus(data, uniqueId, context);
  }
}

const instance = new ErrorSendEmailService();
module.exports = instance;
