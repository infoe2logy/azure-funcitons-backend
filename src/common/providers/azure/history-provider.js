const { CosmosClient } = require('@azure/cosmos');
const { BlobServiceClient } = require('@azure/storage-blob');
const HistoryProvider = require('../../interfaces/history-provider');
const dayjs = require('dayjs');
const CommonMethod = require('../../utills/common-method');

class AzureHistoryProvider extends HistoryProvider {
  constructor(AZURE_CREDENTIALS) {
    super();
    this.blobServiceClient = BlobServiceClient.fromConnectionString(AZURE_CREDENTIALS.AZURESTORAGECONNECTIONSTRING);
    this.client = new CosmosClient(AZURE_CREDENTIALS.AZURECOSMOSCONNECTIONSTRING);
    this.databaseName = AZURE_CREDENTIALS.AZURECOSMOSDBNAME || 'chatbot';
    this.containerName = AZURE_CREDENTIALS.TABLEWIDGETCONVERSATIONHISTORY;
  }

  async _getContainer() {
    const database = this.client.database(this.databaseName);
    const container = database.container(this.containerName);
    try {
      await container.read();
    } catch (error) {
      if (error.code !== 404) {
        throw error;
      }
    }
    return container;
  }

  async getConversationHistory(id, pageNo, perPage, searchQuery, logFileName = 'history-file', uniqueId, context, continuationToken = null) {
    let container, queryText, parameters, updatedItems;
    try {
      if (!id) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Bot ID is required.`, logFileName);
        let error = new Error('Bot ID is required');
        error.isCustom = true;
        throw error;
      }
      container = await this._getContainer();
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Acquired Cosmos DB container`, logFileName);

      queryText = 'SELECT c.id, c.botId, c.name, c.firstName, c.lastName, c.email, c.phone, c.date, c.messages, c.status, c.endDate, c.customText1Answer FROM c WHERE c.botId = @botId';
      parameters = [{ name: '@botId', value: id }];

      if (searchQuery) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Search query applied: ${searchQuery}`, logFileName);
        const normalized = searchQuery.trim().toLowerCase();
        if (!["guest", "user", "guest user"].includes(normalized)) {
          const isoDatePrefix = CommonMethod.toISODatePrefix(searchQuery.trim());
          if (isoDatePrefix) {
            queryText += ' AND STARTSWITH(c.date, @searchDate)';
            parameters.push({ name: '@searchDate', value: isoDatePrefix });
            await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Date search detected. Using ISO prefix: ${isoDatePrefix}`, logFileName);
          } else {
            queryText += ' AND (CONTAINS(c.name, @searchQuery) OR CONTAINS(c.firstName, @searchQuery) OR CONTAINS(c.lastName, @searchQuery))';
            parameters.push({ name: '@searchQuery', value: searchQuery.trim() });
            await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Name search detected: ${searchQuery}`, logFileName);
          }
        }
      }

      queryText += ' ORDER BY c.date DESC OFFSET @offset LIMIT @limit';
      parameters.push(
        { name: '@offset', value: (pageNo - 1) * perPage },
        { name: '@limit', value: perPage }
      );

      const querySpec = { query: queryText, parameters };
      const options = continuationToken ? { continuationToken } : {};
      const { resources: items, continuationToken: newContinuationToken } = await container.items.query(querySpec, options).fetchAll();
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Fetched ${items.length} records`, logFileName);

      updatedItems = (items || []).map(item => {
        const messages = item.messages || [];
        let latestMessage = null;
        if (messages.length > 0) {
          const maxTimestamp = Math.max(...messages.map(m => new Date(m.timestamp).getTime()));
          latestMessage = [...messages].reverse().find(m => new Date(m.timestamp).getTime() === maxTimestamp);
        }
        return {
          ...item,
          messages: latestMessage ? [latestMessage] : [],
        };
      });

      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Processed ${updatedItems.length} items to extract latest messages`, logFileName);

      return {
        updatedItems,
        continuationToken: newContinuationToken,
        page: pageNo
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error in getConversationHistory: ${error.message}`, logFileName);
      throw error;
    } finally {
      container = null;
      queryText = null;
      parameters = null;
      updatedItems = null;
    }
  }

  async getUserMessages(id, logFileName = 'history-file', uniqueId, context) {
    let container, querySpec;
    try {
      if (!id) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - User ID is required`, logFileName);
        let error = new Error('User ID is required');
        error.isCustom = true;
        throw error;
      }
      container = await this._getContainer();
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Acquired Cosmos DB container`, logFileName);
      querySpec = {
        query: 'SELECT * FROM c WHERE c.id = @Id ORDER BY c.date DESC',
        parameters: [{ name: '@Id', value: id }],
      };
      const { resources: items } = await container.items.query(querySpec).fetchAll();
      await CommonMethod.writeNewLog(`\n  Process ID - ${uniqueId} - Fetched ${items.length} records`, logFileName);
      return items || [];
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error in getUserMessages: ${error.message}`, logFileName);
      throw error;
    } finally {
      container = null;
      querySpec = null;
    }
  }

  async exportUserMessages(id, logFileName = 'history-file', uniqueId, context) {
    let container, querySpec, userData, formatMessagesAsQA, rows, csvContent;
    try {
      if (!id) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - ID is required for exporting user messages`, logFileName);
        let error = new Error('User ID is required');
        error.isCustom = true;
        throw error;
      }
      container = await this._getContainer();
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Acquired Cosmos DB container`, logFileName);
      querySpec = {
        query: 'SELECT c.name, c.email, c.phone, c.date, c.endDate, c.messages FROM c WHERE c.id = @Id ORDER BY c.date DESC',
        parameters: [{ name: '@Id', value: id }],
      };
      const { resources: items } = await container.items.query(querySpec).fetchAll();
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Fetched ${items.length} records`, logFileName);
      userData = items[0];
      if (!userData) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - No user data found for ID: ${id}`, logFileName);
        return { csvContent: '', fileName: 'userMessages.csv' };
      }
      formatMessagesAsQA = (messages) => {
        if (!messages || messages.length === 0) {
          return [];
        } else {
          return messages
            .map((m, i) =>
              m.sender === 'user'
                ? {
                    question: m.message,
                    answer: (messages.slice(i + 1).find(x => x.sender === 'bot') || {}).message || '',
                  }
                : null
            )
            .filter(Boolean);
        }
      };
      rows = [['Name', 'Email', 'Phone', 'StartDate', 'EndDate', 'Messages']];
      rows.push([
        userData.name || '',
        userData.email || '',
        userData.phone || '',
        userData.date ? dayjs(userData.date).format('M/D/YYYY, h:mm A') : '',
        userData.endDate ? dayjs(userData.endDate).format('M/D/YYYY, h:mm A') : '',
        JSON.stringify(formatMessagesAsQA(userData.messages)) || '',
      ]);
      csvContent = rows
        .map(row => row.map(field => `"${String(field).replace(/"/g, '""')}"`).join(','))
        .join('\n');
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - CSV content generated successfully`, logFileName);
      return { csvContent, fileName: 'userMessages.csv' };
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error in exportUserMessages: ${error.message}`, logFileName);
      throw error;
    } finally {
      container = null;
      querySpec = null;
      userData = null;
      formatMessagesAsQA = null;
      rows = null;
      csvContent = null;
    }
  }

  async deleteConversationHistory(data, logFileName = 'history-file', uniqueId, context) {
    let container, querySpec, item, updatedMessages, updatedItem;
    try {
      if (!data.id) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Conversation ID is required`, logFileName);
        let error = new Error('Conversation ID is required');
        error.isCustom = true;
        throw error;
      }
      container = await this._getContainer();
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Cosmos DB container acquired`, logFileName);
      querySpec = {
        query: 'SELECT * FROM c WHERE c.botId = @botId AND c.id = @id',
        parameters: [
          { name: '@botId', value: data.botId },
          { name: '@id', value: data.id }
        ]
      };
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Query params prepared for deleteConversationHistory`, logFileName);
      const { resources: items } = await container.items.query(querySpec).fetchAll();
      item = items && items[0];
      if (!item) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - No conversation found for ID: ${data.id}`, logFileName);
        let error = new Error('Conversation not found');
        error.isCustom = true;
        throw error;
      }
      updatedMessages = (item.messages || []).map(msg => ({
        ...msg,
        isDeleted: true,
      }));
      updatedItem = {
        ...item,
        messages: updatedMessages,
        updatedAt: new Date().toISOString(),
      };
      await container.item(item.id, item.botId).replace(updatedItem);
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Soft deleted messages for conversation ID: ${data.id}`, logFileName);
      return { success: true };
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error in deleteConversationHistory: ${error.message}`, logFileName);
      throw error;
    } finally {
      container = null;
      querySpec = null;
      item = null;
      updatedMessages = null;
      updatedItem = null;
    }
  }
}

module.exports = AzureHistoryProvider;