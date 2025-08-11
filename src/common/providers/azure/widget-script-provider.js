const { CosmosClient } = require('@azure/cosmos');
const { BlobServiceClient } = require('@azure/storage-blob');
const { SearchClient, AzureKeyCredential } = require('@azure/search-documents');
const { AzureOpenAI } = require('openai');
const nodemailer = require('nodemailer');
const WidgetScriptConfigurationProvider = require('../../interfaces/widget-script-provider');
const { base64Decode } = require('../../utills/common-method');
const { v4: uuidv4 } = require('uuid');
const CommonMethod = require('../../utills/common-method');
const Model_Temprature = process.env.MODEL_TEMPRATRUE;
const Model_Maxtokens = process.env.MODEL_MAXTOKENS;
const Model_NoMatchMessage = process.env.MODEL_NOMATCHMESSAGE;

let greetingKeywordsString = process.env.GREETING_KEYWORDS || "";
greetingKeywordsString = greetingKeywordsString.replace(/^"(.*)"$/, '$1');
const greetingKeywords = greetingKeywordsString.split(',').map(k => k.trim().toLowerCase()).filter(k => k);

let escalationKeywordsString = process.env.ESCALATION_KEYWORDS || "";
escalationKeywordsString = escalationKeywordsString.replace(/^"(.*)"$/, '$1');
const escalationKeywords = escalationKeywordsString.split(',').map(k => k.trim().toLowerCase()).filter(k => k);

let politeKeywordsString = process.env.POLITE_KEYWORDS || "";
politeKeywordsString = politeKeywordsString.replace(/^"(.*)"$/, '$1');
const politeKeywords = politeKeywordsString.split(',').map(k => k.trim().toLowerCase()).filter(k => k);

class AzureWidgetScriptConfigurationProvider extends WidgetScriptConfigurationProvider {
  constructor(AZURE_CREDENTIALS) {
    super();
    this.blobServiceClient = BlobServiceClient.fromConnectionString(AZURE_CREDENTIALS.AZURESTORAGECONNECTIONSTRING);
    this.client = new CosmosClient(AZURE_CREDENTIALS.AZURECOSMOSCONNECTIONSTRING);
    this.databaseName = AZURE_CREDENTIALS.AZURECOSMOSDBNAME;
    this.containerName = AZURE_CREDENTIALS.TABLEBOTSETTING;
    this.TABLEWIDGETCONVERSATIONHISTORY = AZURE_CREDENTIALS.TABLEWIDGETCONVERSATIONHISTORY;
    this.TABLEKNOWLEDGEBASE = AZURE_CREDENTIALS.TABLEKNOWLEDGEBASE;
    this.aiModelConfig = {
      endpoint: AZURE_CREDENTIALS.AZUREOPENAIENDPOINT,
      apiKey: AZURE_CREDENTIALS.AZUREOPENAIKEY,
      searchEndpoint: AZURE_CREDENTIALS.AZUREAISEARCHENDPOINT,
      searchKey: AZURE_CREDENTIALS.AZUREAISEARCHKEY,
      searchIndex: AZURE_CREDENTIALS.AZUREAIMODELSEARCHINDEX,
      deploymentName: AZURE_CREDENTIALS.AZUREOPENAIDEPLOYMENTNAME,
      apiVersion: AZURE_CREDENTIALS.OPENAIAPIVERSION,
    };
    this.RECAPTCHA_SECRET_KEY = AZURE_CREDENTIALS.RECAPTCHASECRETKEY;
    this.RECAPTCHAVERIFYURL = AZURE_CREDENTIALS.RECAPTCHAVERIFYURL;
    this.SMTPHOST = AZURE_CREDENTIALS.SMTPHOST;
    this.SMTPUSER = AZURE_CREDENTIALS.SMTPUSER;
    this.SMTPPORT = AZURE_CREDENTIALS.SMTPPORT;
    this.SMTPPASS = AZURE_CREDENTIALS.SMTPPASS;
  }

  async _getContainer(containerName) {
    const database = this.client.database(this.databaseName);
    const container = database.container(containerName ? containerName : this.containerName);
    try {
      await container.read();
    } catch (error) {
      if (error.code !== 404) throw error;
    }
    return container;
  }

  async getWidgetscriptPrechatDetails(id, logFileName = 'widget-script-file', uniqueId, context) {
    const container = await this._getContainer();
    try {
      if (!id) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Invalid id provided: ${id}`, logFileName);
        let error = new Error('Invalid id provided');
        error.isCustom = true;
        throw error;
      }
      const querySpec = {
        query: 'SELECT c.id, c.generalInformation, c.preChatForm, c.botInformation FROM c WHERE c.id = @id',
        parameters: [{ name: '@id', value: id }]
      };
      const { resources } = await container.items.query(querySpec).fetchAll();
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Successfully fetched prechat details for id: ${id}`, logFileName);
      return resources?.[0] || {};
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error fetching prechat details for id: ${id} - ${error.message}`, logFileName);
      throw error;
    }
  }

  async savePrechatResponse(data, logFileName = 'widget-script-file', uniqueId, context) {
    const container = await this._getContainer(this.TABLEWIDGETCONVERSATIONHISTORY);
    try {
      const id = data.id;
      const botId = data.botId;
      if (!id || !botId) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Invalid id or botId provided: id=${id}, botId=${botId}`, logFileName);
        let error = new Error('Invalid id or botId provided');
        error.isCustom = true;
        throw error;
      }
      const querySpec = {
        query: 'SELECT * FROM c WHERE c.id = @id AND c.botId = @botId',
        parameters: [
          { name: '@id', value: id },
          { name: '@botId', value: botId }
        ]
      };
      const { resources } = await container.items.query(querySpec).fetchNext();
      if (resources.length > 0 && id === resources[0].id) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Existing record found for id: ${id}, botId: ${botId}`, logFileName);
        return true;
      } else {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - No existing record found for id: ${id}, botId: ${botId}. Creating new record.`, logFileName);
        const { resource: createdItem } = await container.items.create(data);
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Successfully created new record for id: ${id}, botId: ${botId}`, logFileName);
        return createdItem;
      }
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error saving prechat response for id: ${data.id}, botId: ${data.botId} - ${error.message}`, logFileName);
      throw error;
    }
  }

  detectGreetingInteraction(query) {
    const keyword = query.trim().toLowerCase();
    return greetingKeywords.some(phrase => {
      const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'i');
      return regex.test(keyword);
    });
  }

  detectPoliteInteraction(query) {
    const keyword = query.trim().toLowerCase();
    return politeKeywords.some(phrase => {
      const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'i');
      return regex.test(keyword);
    });
  }

  detectEscalationInteraction(query) {
    const keyword = query.trim().toLowerCase();
    return escalationKeywords.some(phrase => {
      const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'i');
      return regex.test(keyword);
    });
  }

  async chatConversation(data, logFileName = 'widget-script-file', uniqueId, context) {
    const container = await this._getContainer();
    const conversationHistoryContainer = await this._getContainer(this.TABLEWIDGETCONVERSATIONHISTORY);
    const uniqueCode = uuidv4().split('-')[0];
    let querySuccessRate = 0;
    const queryTokens = Math.ceil(data.query.length / 4);
    await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Calculated query tokens: ${queryTokens}`, logFileName);
    try {
      if (!data.id || !data.botId) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Invalid id or botId provided: id=${data.id}, botId=${data.botId}`, logFileName);
        let error = new Error('Invalid id or botId provided');
        error.isCustom = true;
        throw error;
      }
      const userQuery = {
        query: 'SELECT * FROM c WHERE c.id = @id AND c.botId = @botId',
        parameters: [
          { name: '@id', value: data.id },
          { name: '@botId', value: data.botId }
        ]
      };
      const { resources: userResources } = await conversationHistoryContainer.items.query(userQuery).fetchAll();
      const user = userResources?.[0] || {};
      const maxTokensOfUser = user?.maxTokensOfUser || 0;
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Retrieved user data with maxTokensOfUser: ${maxTokensOfUser}`, logFileName);
      const aiModelQuery = {
        query: 'SELECT c.aiModelSetting, c.generalInformation.maxTokensForSingleThread, c.botInformation.cloneMessage, c.botInformation.noMatchMessage, c FROM c WHERE c.id = @id',
        parameters: [{ name: '@id', value: data.botId }]
      };
      const { resources: aiResources } = await container.items.query(aiModelQuery).fetchAll();
      const aiModel = aiResources?.[0]?.aiModelSetting || {};
      const maxTokensForSingleThread = aiResources[0]?.maxTokensForSingleThread || 100;
      const cloneMessage = aiResources?.[0]?.cloneMessage || "";
      const noMatchMessage = aiResources?.[0]?.noMatchMessage || "";
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Retrieved AI model settings with maxTokensForSingleThread: ${maxTokensForSingleThread}`, logFileName);
      let result = '';
      let retrieval = {};
      let updatedTitles = [];
      let isPoliteKeyword = this.detectPoliteInteraction(data.query);
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Polite interaction detected: ${isPoliteKeyword}`, logFileName);
      let isGreetingKeyword = this.detectGreetingInteraction(data.query);
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Greeting interaction detected: ${isGreetingKeyword}`, logFileName);
      if (maxTokensOfUser < maxTokensForSingleThread) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - maxTokensOfUser (${maxTokensOfUser}) is less than maxTokensForSingleThread (${maxTokensForSingleThread}). Proceeding with document search.`, logFileName);
        if (isPoliteKeyword === true) {
          result = cloneMessage;
          await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Using cloneMessage as result due to polite interaction.`, logFileName);
          querySuccessRate = 0;
          updatedTitles = [];
          return await this._updateConversationHistory(conversationHistoryContainer, data, user, result, updatedTitles, queryTokens, maxTokensOfUser, querySuccessRate);
        }
        if (isGreetingKeyword === true) {
          result = await this.rephraseWithOpenAI(retrieval?.combinedChunks || '', data.query, aiModel);
          await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Using ai greeting response as result due to greeting interaction. ${result}`, logFileName);
          querySuccessRate = 0;
          updatedTitles = [];
          return await this._updateConversationHistory(conversationHistoryContainer, data, user, result, updatedTitles, queryTokens, maxTokensOfUser, querySuccessRate);
        }
        retrieval = await this.searchDocuments(data.query, aiModel, uniqueCode, logFileName, uniqueId);
        result = await this.rephraseWithOpenAI(retrieval.combinedChunks, data.query, aiModel);
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Rephrased result from the ai model: ${result}`, logFileName);
        const uniqueTitles = [...new Set(retrieval.titles)];
        updatedTitles = uniqueTitles.map(item => {
          return /(https?:\/\/[^\s]+)/.test(item) ? `<a href="${item.match(/https?:\/\/[^\s]+/)[0]}" target="_blank">${item}</a>` : item;
        });
        let isEscalationKeyword = this.detectEscalationInteraction(result);
        if (isEscalationKeyword === true) {
          result = noMatchMessage || Model_NoMatchMessage;
          await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - No match response as result due to not have answer in KB.`, logFileName);
          querySuccessRate = 0;
          updatedTitles = [];
          return await this._updateConversationHistory(conversationHistoryContainer, data, user, result, updatedTitles, queryTokens, maxTokensOfUser, querySuccessRate);
        }
        if (result) {
          await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Document search returned a result. Updating conversation history.`, logFileName);
          querySuccessRate = 1;
          return await this._updateConversationHistory(conversationHistoryContainer, data, user, result, updatedTitles, queryTokens, maxTokensOfUser, querySuccessRate);
        } else {
          await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Document search returned no results.`, logFileName);
        }
      } else {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - maxTokensOfUser (${maxTokensOfUser}) exceeded maxTokensForSingleThread (${maxTokensForSingleThread}). Handling max tokens exceeded.`, logFileName);
        return await this._handleMaxTokensExceeded(conversationHistoryContainer, data, user, queryTokens, maxTokensOfUser);
      }
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error in chatConversation: ${error.message}`, logFileName);
      throw error;
    }
  }

  async searchDocuments(query, aiModel, uniqueCode, logFileName = 'widget-script-file', uniqueId) {
    try {
      const knowledgeBaseContainer = await this._getContainer(this.TABLEKNOWLEDGEBASE);
      const searchClient = new SearchClient(
        this.aiModelConfig.searchEndpoint,
        this.aiModelConfig.searchIndex,
        new AzureKeyCredential(this.aiModelConfig.searchKey)
      );
      const searchResults = await searchClient.search(query, { top: 1 });
      const chunks = [];
      const titles = [];
      for await (const result of searchResults.results) {
        const chunk = result.document.chunk;
        const title = result.document.title;
        const titleQuery = {
          query: `SELECT c.enableSource FROM c WHERE CONTAINS(c.url, @title)` ,
          parameters: [ { name: '@title', value: title } ]
        };
        const { resources: titleResources } = await knowledgeBaseContainer.items.query(titleQuery).fetchAll();
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Retrieved Resources: ${title}`, logFileName);
        if (titleResources[0]?.enableSource === true) {
          const match = title.match(/_(.*?)\./);
          const encodedTitle = match ? match[1] : null;
          const decodedTitle = encodedTitle ? await base64Decode(encodedTitle) : null;
          if (decodedTitle) titles.push(decodedTitle);
        }
        if (chunk) chunks.push(chunk);
      }
      const combinedChunks = chunks.join("\n\n");
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - uniqueCode: ${uniqueCode} \n User's Query: ${query} \n Below the retrieval results: ${combinedChunks}`,
        logFileName
      );
      return { combinedChunks, titles };
    } catch (error) {
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Error while searching documents: ${error.message}`,
        logFileName
      );
      throw error;
    }
  }

  async rephraseWithOpenAI(documents, query, aiModel) {
    const client = new AzureOpenAI({
      endpoint: this.aiModelConfig.endpoint,
      apiKey: this.aiModelConfig.apiKey,
      deployment: aiModel.modelName || this.aiModelConfig.deploymentName,
      apiVersion: this.aiModelConfig.apiVersion,
    });
    const modelPrompt = ` Query : ${query}\n\nretrievals : ${documents}\n`;
    try {
      const prompt = `${aiModel.basePrompt} ${modelPrompt}`;
      const completion = await client.chat.completions.create({
        model: aiModel.modelName,
        messages: [{ role: "user", content: prompt }],
        max_tokens: Number(aiModel.maxTokens) || Number(Model_Maxtokens),
        temperature: Number(aiModel.temperature) || Number(Model_Temprature),
      });
      const result = completion.choices[0].message.content.trim();
      return result;
    } catch (error) {
      throw error;
    }
  }

  async _updateConversationHistory(container, data, user, result, updatedTitles = [], queryTokens, maxTokensOfUser, querySuccessRate = 0) {
    const responseTokens = Math.ceil(result?.length / 4);
    const newMaxTokens = queryTokens + responseTokens + maxTokensOfUser;
    const messages = user.messages || [];
    const newMessages = [
      {
        id: `${Date.now()}${Math.random().toString(36).substring(2, 8)}`,
        sender: "user",
        message: data.query,
        timestamp: new Date(),
      },
      {
        id: `${Date.now()}${Math.random().toString(36).substring(2, 8)}`,
        sender: "bot",
        message: result,
        timestamp: new Date(),
        sources: updatedTitles.length > 0 ? updatedTitles : [],
      },
    ];
    const updatedQuerySuccessRate = user.querySuccessRate + querySuccessRate;
    const updatedDocument = {
      ...user,
      botId: data.botId,
      maxTokensOfUser: newMaxTokens,
      id: data.id,
      messages: [...messages, ...newMessages],
      querySuccessRate: updatedQuerySuccessRate,
    };
    try {
      const partitionKey = data.botId;
      await container.item(data.id, partitionKey).replace(updatedDocument);
      return newMessages;
    } catch (error) {
      throw new Error("Failed to update document");
    }
  }

  async _handleMaxTokensExceeded(container, data, user, queryTokens, maxTokensOfUser) {
    const newMaxTokens = queryTokens + maxTokensOfUser;
    const messages = user.messages || [];
    const newMessages = [
      {
        id: `${Date.now()}${Math.random().toString(36).substring(2, 8)}`,
        sender: "user",
        message: data.query,
        timestamp: new Date(),
      },
      {
        id: `${Date.now()}${Math.random().toString(36).substring(2, 8)}`,
        sender: "bot",
        message: "Apologies, but the maximum token limit has been exceeded. Please start a new chat.",
        timestamp: new Date(),
      },
    ];
    const updatedDocument = {
      ...user,
      botId: data.botId,
      maxTokensOfUser: newMaxTokens,
      id: data.id,
      messages: [...messages, ...newMessages],
    };
    try {
      const partitionKey = data.botId;
      await container.item(data.id, partitionKey).replace(updatedDocument);
      return { newMessages, tokenExceeded: true };
    } catch (error) {
      throw new Error("Failed to update document");
    }
  }

  async getChatConversationDetails(data, logFileName = 'widget-script-file', uniqueId, context) {
    try {
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Starting getChatConversationDetails for sessionId: ${data.sessionId}, botId: ${data.botId}`,
        logFileName
      );
      const container = await this._getContainer(this.TABLEWIDGETCONVERSATIONHISTORY);
      const querySpec = {
        query: 'SELECT c.messages FROM c WHERE c.id = @id AND c.botId = @botId',
        parameters: [
          { name: '@id', value: data.sessionId },
          { name: '@botId', value: data.botId }
        ]
      };
      const result = await container.items.query(querySpec).fetchAll();
      if (!result.resources.length || Object.keys(result.resources[0]).length === 0) {
        await CommonMethod.writeNewLog(
          `\n Process ID - ${uniqueId} - No chat messages found for sessionId: ${data.sessionId}`,
          logFileName
        );
        return [];
      }
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Retrieved chat messages for sessionId: ${data.sessionId}`,
        logFileName
      );
      let messages = result?.resources[0]?.messages || [];
      messages = messages.filter(
        (message) =>
          message?.isChatHide !== true &&
          message?.isDeleted !== true &&
          message?.isPrechat !== true
      );
      return { messages };
    } catch (error) {
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Error fetching chat conversation details: ${error.message}`,
        logFileName
      );
      throw new Error('Bot details not found');
    }
  }

  async sendEmail(data, logFileName = 'widget-script-file', uniqueId, context) {
    try {
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Starting sendEmail for email: ${data.email}, sessionId: ${data.sessionId}, botId: ${data.botId}`,
        logFileName
      );
      const container = await this._getContainer(this.TABLEWIDGETCONVERSATIONHISTORY);
      const toMail = data.email;
      const id = data.sessionId;
      const botId = data.botId;
      const querySpec = {
        query: 'SELECT * FROM c WHERE c.id = @id AND c.botId = @botId',
        parameters: [
          { name: '@id', value: id },
          { name: '@botId', value: botId }
        ]
      };
      if (!id || !botId) {
        await CommonMethod.writeNewLog(
          `\n Process ID - ${uniqueId} - Invalid id or botId provided: id=${id}, botId=${botId}`,
          logFileName
        );
        let error = new Error('Invalid id or botId provided');
        error.isCustom = true;
        throw error;
      }
      const { resources: docs } = await container.items.query(querySpec).fetchAll();
      const document = docs[0];
      const now = new Date().toISOString();
      let previousChatDuration = document.averageChatDuration || 0;
      let chatStartDate = document.startDate;
      let chatEndDate = now;
      let currentChatDuration = new Date(chatEndDate) - new Date(chatStartDate);
      currentChatDuration = Math.floor(currentChatDuration / 1000);
      let averageChatDuration = (previousChatDuration + currentChatDuration) / 2;
      let longestChatDuration = document.longestChatDuration || 0;
      if (currentChatDuration > longestChatDuration) {
        longestChatDuration = currentChatDuration;
      }
      if (id) {
        await container.item(id, botId).patch([
          { op: "replace", path: "/status", value: "inactive" },
          { op: "add", path: "/endDate", value: new Date().toISOString() },
          { op: "replace", path: "/averageChatDuration", value: averageChatDuration },
          { op: "replace", path: "/longestChatDuration", value: longestChatDuration },
        ]);
        await CommonMethod.writeNewLog(
          `\n Process ID - ${uniqueId} - Updated conversation status to inactive for id: ${id}, botId: ${botId}`,
          logFileName
        );
        const transporter = nodemailer.createTransport({
          host: this.SMTPHOST,
          port: this.SMTPPORT,
          secure: false,
          auth: {
            user: this.SMTPUSER,
            pass: this.SMTPPASS,
          },
          tls: {
            rejectUnauthorized: false
          }
        });
        await CommonMethod.writeNewLog(
          `\n Process ID - ${uniqueId} - SMTP transporter configured`,
          logFileName
        );
        const mailOptions = {
          from: this.SMTPUSER,
          to: toMail,
          subject: 'Chat timeout notification',
          text: `User chat has been ended!\n\nHere is conversation history:\n${data.data}`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h2 style="color: #333;">Chat Timeout Notification</h2>
              <p style="font-size: 16px;">User chat has been ended!</p>
              <h3 style="color: #444;">Conversation History:</h3>
              <div style="background: #f5f5f5; padding: 15px; border-radius: 5px;">
                <pre style="white-space: pre-wrap; margin: 0;">${data.data}</pre>
              </div>
            </div>
          `,
        };
        const info = await transporter.sendMail(mailOptions);
        await CommonMethod.writeNewLog(
          `\n Process ID - ${uniqueId} - Email sent successfully to: ${toMail}, response: ${info.response}`,
          logFileName
        );
      } else {
        await CommonMethod.writeNewLog(
          `\n Process ID - ${uniqueId} - Session ID is required.`,
          logFileName
        );
        return;
      }
    } catch (error) {
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Error in sendEmail: ${error.message}`,
        logFileName
      );
      throw error;
    }
  }

  async validateRecaptcha(recaptchaResponse, logFileName = 'widget-script-file') {
    const verificationUrl = `${this.RECAPTCHAVERIFYURL}?secret=${this.RECAPTCHA_SECRET_KEY}&response=${recaptchaResponse}`;
    try {
      const response = await fetch(verificationUrl, { method: 'POST' });
      const data = await response.json();
      await CommonMethod.writeNewLog( `\n reCAPTCHA validation response: ${JSON.stringify(data)}`, logFileName);
      return data;
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Error during reCAPTCHA validation: ${error.message}`, logFileName);
      throw new Error(error.message || 'Failed to validate reCAPTCHA');
    }
  }

  async chatWidgetAuthentication(req, res, next) {
    try {
      const isWidgetScript = req.headers.iswidgetscript;
      if (isWidgetScript != 'true') {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      return next();
    } catch (error) {
      return res.status(401).json({ message: 'Unauthorized', error: error.message });
    }
  }

  async userResponse(data, logFileName = 'widget-script-file', uniqueId, context) {
    try {
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Starting userResponse for id: ${data.sessionId}, botId: ${data.botId}`,
        logFileName
      );
      const container = await this._getContainer(this.TABLEWIDGETCONVERSATIONHISTORY);
      if (!data.sessionId || !data.botId) {
        await CommonMethod.writeNewLog(
          `\n Process ID - ${uniqueId} - Invalid id or botId provided: id=${data.id}, botId=${data.botId}`,
          logFileName
        );
        let error = new Error('Invalid id or botId provided');
        error.isCustom = true;
        throw error;
      }
      const querySpec = {
        query: 'SELECT * FROM c WHERE c.id = @id AND c.botId = @botId',
        parameters: [
          { name: '@id', value: data.sessionId },
          { name: '@botId', value: data.botId }
        ]
      };
      const { resources } = await container.items.query(querySpec).fetchAll();
      if (resources.length > 0) {
        const item = resources[0];
        item.messages.push({
          id: `${Date.now()}${Math.random().toString(36).substring(2, 8)}`,
          sender: "bot",
          message: data.response,
          timestamp: new Date(),
        });
        await container.item(item.id, item.botId).replace(item);
        await CommonMethod.writeNewLog(
          `\n Process ID - ${uniqueId} - User response saved successfully for id: ${data.id}, botId: ${data.botId}`,
          logFileName
        );
      } else {
        await CommonMethod.writeNewLog(
          `\n Process ID - ${uniqueId} - No record found for id: ${data.id}, botId: ${data.botId}`,
          logFileName
        );
      }
    } catch (error) {
      await CommonMethod.writeNewLog(
        `\n Process ID - ${uniqueId} - Error saving user response for id: ${data.id}, botId: ${data.botId}: ${error.message}`,
        logFileName
      );
      throw error;
    }
  }
}

module.exports = AzureWidgetScriptConfigurationProvider;
