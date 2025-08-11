const AzureDataProvider = require('../providers/azure/user-data-provider');
// const AWSDataProvider = require('../providers/aws/user-data-provider');
// require('dotenv').config();
const { getSecretValueCredentialOfAzure } = require('../utills/common-method');
// const { getSecretValueCredentialOfAws } = require('../utills/common-method');

class UserService {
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
        return new AzureDataProvider(this.AZURE_CREDENTIALS);
      // case 'aws':
      //   this.AWS_CREDENTIALS = await getSecretValueCredentialOfAws(context);
      //   return new AWSDataProvider(this.AWS_CREDENTIALS);
      default:
        throw new Error('Invalid DB provider specified in INFRA_PROVIDER');
    }
  }

  async registerUser(userData, isAdmin, uniqueId, context) {
    await this.initialize(context);
    return this.provider.registerUser(userData, isAdmin, uniqueId, context);
  }

  async validateRegisterUserOtp(data, uniqueId, context) {
    await this.initialize(context);
    return this.provider.validateRegisterUserOtp(data, uniqueId, context);
  }

  async loginUser(userData, uniqueId, context) {
    await this.initialize(context);
    return this.provider.loginUser(userData, uniqueId, context);
  }

  async getRoles(uniqueId, context) {
    await this.initialize(context);
    return this.provider.getRoles(uniqueId, context);
  }

  async resetEmailOtpSend(email, userData, uniqueId, context) {
    await this.initialize(context);
    return this.provider.resetEmailOtpSend(email, userData, uniqueId, context);
  }

  async resetPassword(userData, uniqueId, context) {
    await this.initialize(context);
    return this.provider.resetPassword(userData, uniqueId, context);
  }

  async getUserList(userId, data, uniqueId, context) {
    await this.initialize(context);
    return this.provider.getUserList(userId, data, uniqueId, context);
  }

  async deleteUser(userId, uniqueId, context) {
    await this.initialize(context);
    return this.provider.deleteUser(userId, uniqueId, context);
  }

  async editUser(userData, uniqueId, context) {
    await this.initialize(context);
    return this.provider.editUser(userData, uniqueId, context);
  }

  async changePassword(userData, uniqueId, context) {
    await this.initialize(context);
    return this.provider.changePassword(userData, uniqueId, context);
  }

  async authUser(req, res, next, context) {
    await this.initialize(context);
    return this.provider.authUser(req, res, next, context);
  }

  async scriptExecuteUpdateAllUsers(context) {
    await this.initialize(context);
    return this.provider.scriptExecuteUpdateAllUsers(context);
  }
}

const instance = new UserService();
module.exports = instance;
