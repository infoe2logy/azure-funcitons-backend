const AzureWidgetScriptConfigurationProvider = require('../providers/azure/widget-script-provider');
// const AWSWidgetScriptConfigurationProvider = require('../providers/aws/widget-script-provider');
const { getSecretValueCredentialOfAzure } = require('../utills/common-method');
// const { getSecretValueCredentialOfAws } = require('../utills/common-method');

class WidgetScriptConfigurationService {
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
        return new AzureWidgetScriptConfigurationProvider(this.AZURE_CREDENTIALS);
      // case 'aws':
      //   this.AWS_CREDENTIALS = await getSecretValueCredentialOfAws(context);
      //   return new AWSWidgetScriptConfigurationProvider(this.AWS_CREDENTIALS);
      default:
        throw new Error('Invalid DB provider specified in INFRA_PROVIDER');
    }
  }

  async getWidgetscriptPrechatDetails(id, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.getWidgetscriptPrechatDetails(id, logFileName, uniqueId, context);
  }

  async savePrechatResponse(data, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.savePrechatResponse(data, logFileName, uniqueId, context);
  }

  async chatConversation(data, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.chatConversation(data, logFileName, uniqueId, context);
  }

  async getChatConversationDetails(data, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.getChatConversationDetails(data, logFileName, uniqueId, context);
  }

  async sendEmail(data, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.sendEmail(data, logFileName, uniqueId, context);
  }

  async userLogin(data, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.userLogin(data, logFileName, uniqueId, context);
  }

  async userSignup(data, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.userSignup(data, logFileName, uniqueId, context);
  }

  async userOTPVerify(data, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.userOTPVerify(data, logFileName, uniqueId, context);
  }

  async validateRecaptcha(data, logFileName, context) {
    await this.initialize(context);
    return this.provider.validateRecaptcha(data, logFileName, context);
  }

  async previousChatHideOrShow(data, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.previousChatHideOrShow(data, logFileName, uniqueId, context);
  }

  async chatWidgetAuthentication(req, res, next, context) {
    await this.initialize(context);
    return this.provider.chatWidgetAuthentication(req, res, next, context);
  }

  async resendEmailOtp(data, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.resendEmailOtp(data, logFileName, uniqueId, context);
  }

  async userResponse(data, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.userResponse(data, logFileName, uniqueId, context);
  }

  async languageChange(labels, sourceLanguage, targetLanguage, logFileName, uniqueId, res, context) {
    await this.initialize(context);
    return this.provider.languageChange(labels, sourceLanguage, targetLanguage, logFileName, uniqueId, res, context);
  }

  async updateGuestUserDetails(data, logFileName, uniqueId, context) {
    await this.initialize(context);
    return this.provider.updateGuestUserDetails(data, logFileName, uniqueId, context);
  }

  async uploadBufferData(bufferData, bucketName, folderPath, fileName, region, contentType = 'application/octet-stream', context) {
    await this.initialize(context);
    return this.provider.uploadBufferData(bufferData, bucketName, folderPath, fileName, region, contentType, context);
  }
}

const instance = new WidgetScriptConfigurationService();
module.exports = instance;
