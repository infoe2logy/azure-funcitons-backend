const BotConfigurationService = require('../services/bot-configuration-service');
const CommonMethod = require('../utills/common-method');
// Azure Functions compatible controller (request, context) => { status, body }
 const parseMultipart = require('parse-multipart'); // Add this import at the top

 async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}


module.exports = {
  // GET /bot-configuration/details
  async getConfigurationDetails(request, context) {
    const logFileName = CommonMethod.getFileNameForLog()['BOT_FILE'];
    let uniqueId = Date.now();
    await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Process Started for get the configuration details of bot.`, logFileName);
    try {
      // Azure Functions: query params are in request.quer  y or request.query.get('id')
      let id = request.query?.id || (typeof request.query?.get === 'function' ? request.query.get('id') : undefined);
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Received id: ${id}`, logFileName);
      const details = await BotConfigurationService.getConfigurationDetails(id, logFileName, uniqueId, context );
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Configuration details retrieved successfully.`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'Configuration details get successfully.', details))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error in getConfigurationDetails: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // // POST /bot-configuration/update-details/:id/:pageName
  // async updateConfigurationDetails(request, context) {
  //   const logFileName = CommonMethod.getFileNameForLog()['BOT_FILE'];
  //   let uniqueId = Date.now();
  //   await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Process  Started for update the configuration details of bot.`, logFileName);
  //   try {

  //     context.log("BODY", request.body);
      
  //     // Extract id and pageName from restOfPath if present
  //     let id, pageName;

  //    if (request.params?.restOfPath) {
  //       // Expecting format: update-details/:id/:pageName
  //       const match = request.params.restOfPath.match(/update-details\/([^/]+)\/([^/]+)/);
  //       if (match) {
  //         id = match[1];
  //         pageName = match[2];
  //       }
  //     }

  //     let data = request.body;
  //     await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Received id: ${id}, pageName: ${pageName}, and data: ${JSON.stringify(data)}`, logFileName);

  //     // File upload: Azure Functions puts files in request.formData or request.body.widget_logo
  //     let widget_logo = request.formData?.widget_logo || request.body?.widget_logo;
  //     // If widget_logo is a ReadableStream, convert to buffer
  //     if (widget_logo && typeof widget_logo === 'object' && widget_logo.readable === true && typeof Buffer !== 'undefined') {
  //       widget_logo = await CommonMethod.streamToBuffer(widget_logo);
  //     }
  //     let updateLogo = '';
  //     if (widget_logo && widget_logo.originalname && widget_logo.buffer) {
  //       await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Received widget_logo.`, logFileName);
  //       updateLogo = await BotConfigurationService.uploadFile(widget_logo.originalname, widget_logo.buffer, id, logFileName, uniqueId, context);
  //       await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Logo uploaded successfully: ${updateLogo}`, logFileName);

  //       if (data['generalInformation'] && data['generalInformation']['widgetLogo'] != '') {
  //         await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Previous logo found: ${data['generalInformation']['widgetLogo']}`, logFileName);
  //         // Remove Logo from cloud storage.
  //         await BotConfigurationService.deleteFile(`upload_${id}/${data['generalInformation']['widgetLogo'].split('/').pop()}`, logFileName, uniqueId, context);
  //         await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Previous logo deleted successfully.`, logFileName);
  //       }
  //       if (data['generalInformation']) {
  //         data['generalInformation']['widgetLogo'] = updateLogo;
  //       }
  //     }

  //     // Update general or bot setting details
  //     const details = await BotConfigurationService.updateConfigurationDetails(id, data, logFileName, uniqueId, context);
  //     await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Configuration details updated successfully.`, logFileName);
  //     return {
  //       status: 200,
  //       body: JSON.stringify(CommonMethod.responseGenerator(200, 'Configuration details updated.', { updateLogo }))
  //     };
  //   } catch (error) {
  //     await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error in updateConfigurationDetails: ${error.message}`, logFileName);
  //     return {
  //       status: 500,
  //       body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
  //     };
  //   }
  // },



 async updateConfigurationDetails(request, context) {
    const logFileName = CommonMethod.getFileNameForLog()['BOT_FILE'];
    let uniqueId = Date.now();
    await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Process  Started for update the configuration details of bot.`, logFileName);
    try {
      let id, pageName;
      if (request.params?.restOfPath) {
        const match = request.params.restOfPath.match(/update-details\/([^/]+)\/([^/]+)/);
        if (match) {
          id = match[1];
          pageName = match[2];
        }
      } else {
        id = request.params?.id;
      }
      const formData = await request.formData();
      // Get file
      const file = formData.get('widget_logo');
      let widget_logo = null;
      if (file && typeof file.arrayBuffer === 'function') {
        const buffer = Buffer.from(await file.arrayBuffer());
        const originalname = file.name || file.filename || 'widget_logo';
        widget_logo = { buffer, originalname, mimetype: file.type, size: file.size };
        context.log(`Received widget_logo: name=${originalname}, size=${buffer.length}`);
      }
      // Build data object from formData fields
      let data = {};
      // generalInformation
      data.generalInformation = {
        widgetName: formData.get('generalInformation[widgetName]'),
        widgetLogo: formData.get('generalInformation[widgetLogo]'),
        chatTimeout: formData.get('generalInformation[chatTimeout]'),
        timeoutMessage: formData.get('generalInformation[timeoutMessage]'),
        emailChatTranscript: formData.get('generalInformation[emailChatTranscript]'),
        maxTokensForSingleThread: formData.get('generalInformation[maxTokensForSingleThread]'),
        rank4Or5Exclude: formData.get('generalInformation[rank4Or5Exclude]'),
        tokenLimitExceedMessage: formData.get('generalInformation[tokenLimitExceedMessage]'),
        senderName: formData.get('generalInformation[senderName]'),
        senderEmail: formData.get('generalInformation[senderEmail]'),
      };
      // preChatForm
      data.preChatForm = {
        startMessage: formData.get('preChatForm[startMessage]'),
        collectName: formData.get('preChatForm[collectName]'),
        collectNameStatus: formData.get('preChatForm[collectNameStatus]'),
        collectEmail: formData.get('preChatForm[collectEmail]'),
        collectEmailStatus: formData.get('preChatForm[collectEmailStatus]'),
        collectPhone: formData.get('preChatForm[collectPhone]'),
        collectPhoneStatus: formData.get('preChatForm[collectPhoneStatus]'),
        customText1: formData.get('preChatForm[customText1]'),
        customText1Status: formData.get('preChatForm[customText1Status]'),
        customText2: formData.get('preChatForm[customText2]'),
        customText2Status: formData.get('preChatForm[customText2Status]'),
        visitorName: formData.get('preChatForm[visitorName]'),
        errorMessage: formData.get('preChatForm[errorMessage]'),
        chatform: formData.get('preChatForm[chatform]'),
        nameValidaton: formData.get('preChatForm[nameValidaton]'),
        emailValidaton: formData.get('preChatForm[emailValidaton]'),
        phoneValidaton: formData.get('preChatForm[phoneValidaton]'),
        customText1Validaton: formData.get('preChatForm[customText1Validaton]'),
        customText2Validaton: formData.get('preChatForm[customText2Validaton]'),
        cloneMessage: formData.get('preChatForm[cloneMessage]'),
        noMatchMessage: formData.get('preChatForm[noMatchMessage]'),
        customText3: formData.get('preChatForm[customText3]'),
        customText3Validaton: formData.get('preChatForm[customText3Validaton]'),
        customText3Status: formData.get('preChatForm[customText3Status]'),
        customText4: formData.get('preChatForm[customText4]'),
        customText4Validaton: formData.get('preChatForm[customText4Validaton]'),
        customText4Status: formData.get('preChatForm[customText4Status]'),
        customText5: formData.get('preChatForm[customText5]'),
        customText5Validaton: formData.get('preChatForm[customText5Validaton]'),
        customText5Status: formData.get('preChatForm[customText5Status]'),
      };
      // botInformation
      data.botInformation = {
        quickReplies: [
          formData.get('botInformation[quickReplies][0]'),
          formData.get('botInformation[quickReplies][1]'),
          formData.get('botInformation[quickReplies][2]'),
          formData.get('botInformation[quickReplies][3]'),
          formData.get('botInformation[quickReplies][4]'),
        ].filter(Boolean),
        cloneMessage: formData.get('botInformation[cloneMessage]'),
        noMatchMessage: formData.get('botInformation[noMatchMessage]'),
      };

      context.log("widget_logo", widget_logo);
      context.log(`Received id: ${id}, pageName: ${pageName}, and data: ${JSON.stringify(data)}`);

      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Received id: ${id} and data: ${JSON.stringify(data)}`, logFileName);
      let updateLogo = '';
      if (widget_logo) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Received widget_logo.`, logFileName);
        updateLogo = await BotConfigurationService.uploadFile(widget_logo.originalname, widget_logo.buffer, id, logFileName, uniqueId, context);
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Logo uploaded successfully: ${updateLogo}`, logFileName);
        if (data['generalInformation'] && typeof data['generalInformation']['widgetLogo'] === 'string' && data['generalInformation']['widgetLogo'] !== '') {
          await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Previous logo found: ${data['generalInformation']['widgetLogo']}`, logFileName);
          // await BotConfigurationService.deleteFile(`upload_${id}/${data['generalInformation']['widgetLogo'].split('/').pop()}`, logFileName, uniqueId, context);
          await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Previous logo deleted successfully.`, logFileName);
        }
        data['generalInformation']['widgetLogo'] = updateLogo;
      }
      const details = await BotConfigurationService.updateConfigurationDetails(id, data, logFileName, uniqueId, context);
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Configuration details updated successfully.`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'Configuration details updated.', { updateLogo }))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error in updateConfigurationDetails: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // POST /bot-configuration/get-model-api-key
  async getModelAPIKey(request, context) {
    const logFileName = CommonMethod.getFileNameForLog()['BOT_FILE'];
    const uniqueId = Date.now();
    await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Process Started for get the Model API key.`, logFileName);
    try {
      let params = request.body;
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Received params: ${JSON.stringify(params)}`, logFileName);
      const apiKey = await BotConfigurationService.getModelAPIKey(params, logFileName, uniqueId, context);
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Model API key retrieved successfully.`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'Model API key retrieved successfully.', apiKey))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error in getModelAPIKey: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  }
};
