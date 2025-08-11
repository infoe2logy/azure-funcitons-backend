const WidgetScriptConfigurationService = require('../services/widget-script-service');
const CommonMethod = require('../utills/common-method');

module.exports = {
  // Get Widget Script Prechat Details
  async getWidgetscriptPrechatDetails(request, context) {
    let uniqueId = Date.now();
    const logFileName = CommonMethod.getFileNameForLog()['WIDGET_SCRIPT_FILE'];

    context.log(`$ {uniqueId} - Starting getWidgetscriptPrechatDetails`);

    try {
      await CommonMethod.writeNewLog(`$ {uniqueId} - Starting getWidgetscriptPrechatDetails`, logFileName);
      const body = await request.params;
      context.log(`$ {uniqueId} - Request body: ${body}`);
      let id = body.id;
      context.log(`$ {uniqueId} - Received id: ${id}`);
      await CommonMethod.writeNewLog(`$ {uniqueId} - Received id: $ {id}`, logFileName);
      const details = await WidgetScriptConfigurationService.getWidgetscriptPrechatDetails(id, logFileName, uniqueId, context);
      await CommonMethod.writeNewLog(`$ {uniqueId} - Bot details fetched successfully`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'Bot details fetch successfully.', details))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`$ {uniqueId} - ❌ Error in getWidgetscriptPrechatDetails: $ {error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // Save Prechat Response
  async savePrechatResponse(body, context) {
    let uniqueId = Date.now();
    const logFileName = CommonMethod.getFileNameForLog()['WIDGET_SCRIPT_FILE'];
    try {
      await CommonMethod.writeNewLog(`$ {uniqueId} - Starting savePrechatResponse`, logFileName);
      let data = body;
      if (data.recaptchaResponse) {
        let isValidateRecaptcha = await WidgetScriptConfigurationService.validateRecaptcha(data.recaptchaResponse, context);
        if (!isValidateRecaptcha.success) {
          await CommonMethod.writeNewLog(`$ {uniqueId} - Validation Failed for Recaptcha.`, logFileName);
          return {
            status: 400,
            body: JSON.stringify(CommonMethod.responseGenerator(400, 'Recaptcha validation failed.'))
          };
        }
      }
      delete data.recaptchaResponse;
      const details = await WidgetScriptConfigurationService.savePrechatResponse(data, logFileName, uniqueId, context);
      await CommonMethod.writeNewLog(`$ {uniqueId} - User details saved successfully`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'User details saved successfully.', details))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`$ {uniqueId} - ❌ Error in savePrechatResponse: $ {error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // Chat Conversation
  async chatConversation(body, context) {
    let uniqueId = Date.now();
    const logFileName = CommonMethod.getFileNameForLog()['WIDGET_SCRIPT_FILE'];
    try {
      await CommonMethod.writeNewLog(`$ {uniqueId} - Starting chatConversation`, logFileName);
      let data = body;
      const result = await WidgetScriptConfigurationService.chatConversation(data, logFileName, uniqueId, context);
      await CommonMethod.writeNewLog(`$ {uniqueId} - Answer retrieved successfully`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'Answer retrieved successfully', result))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`$ {uniqueId} - ❌ Error in chatConversation: $ {error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // Get Chat Conversation Details
  async getChatConversationDetails(body, context) {
    let uniqueId = Date.now();
    const logFileName = CommonMethod.getFileNameForLog()['WIDGET_SCRIPT_FILE'];
    try {
      await CommonMethod.writeNewLog(`$ {uniqueId} - Starting getChatConversationDetails`, logFileName);
      let data = body;
      const result = await WidgetScriptConfigurationService.getChatConversationDetails(data, logFileName, uniqueId, context);
      await CommonMethod.writeNewLog(`$ {uniqueId} - Answer retrieved successfully`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'Answer retrieved successfully', result))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`$ {uniqueId} - ❌ Error in getChatConversationDetails: $ {error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // Send Email
  async sendEmail(body, context) {
    let uniqueId = Date.now();
    const logFileName = CommonMethod.getFileNameForLog()['WIDGET_SCRIPT_FILE'];
    try {
      await CommonMethod.writeNewLog(`$ {uniqueId} - Starting sendEmail`, logFileName);
      let data = body;
      const result = await WidgetScriptConfigurationService.sendEmail(data, logFileName, uniqueId, context);
      await CommonMethod.writeNewLog(`$ {uniqueId} - Email sent successfully`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'Email sent successfully', result))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`$ {uniqueId} - ❌ Error in sendEmail: $ {error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // User Response
  async userResponse(body, context) {
    let uniqueId = Date.now();
    const logFileName = CommonMethod.getFileNameForLog()['WIDGET_SCRIPT_FILE'];
    try {
      await CommonMethod.writeNewLog(`$ {uniqueId} - Starting userResponse`, logFileName);
      let data = body;
      const result = await WidgetScriptConfigurationService.userResponse(data, logFileName, uniqueId, context);
      await CommonMethod.writeNewLog(`$ {uniqueId} - User response processed successfully`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'User response processed successfully', result))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`$ {uniqueId} - ❌ Error in userResponse: $ {error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

   
};
