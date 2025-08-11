const historyService = require('../services/history-service');
const CommonMethod = require('../utills/common-method');

module.exports = {
  // GET /history/list/:id
  async getConversationHistory(request, context) {
    let FILE_NAMES = CommonMethod.getFileNameForLog();
    const logFileName = FILE_NAMES['HISTORY_FILE'];
    const uniqueId = Date.now();
    await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Process started for get the conversations.`, logFileName);

    let id, page, itemsPerPage, searchQuery, lastEvaluatedKey;
    context.log("history data", request.query,  request.params);
    
    if (request.query && typeof request.query.get === 'function') {
        // Extract id from restOfPath using regex
        const restOfPath = request.params?.restOfPath || '';
        const match = restOfPath.match(/list\/([^\/]+)/);
        id = match ? match[1] : null;
        page = request.query.get('page');
        itemsPerPage = request.query.get('itemsPerPage');
        searchQuery = request.query.get('searchQuery');
        lastEvaluatedKey = request.query.get('lastEvaluatedKey');
    }
    const pageNo = parseInt(page) || 1;
    const perPage = parseInt(itemsPerPage) || 10;

    if (!id) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Conversation ID is required.`, logFileName);
      return {
        status: 400,
        body: CommonMethod.responseGenerator(400, 'Conversation ID is required.')
      };
    }

    try {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Params for fetch data : id=${id}, pageNo=${pageNo}, perPage=${perPage}, searchQuery=${searchQuery}, lastEvaluatedKey=${lastEvaluatedKey}`, logFileName);
      const chatDetails = await historyService.getConversationHistory(id, pageNo, perPage, searchQuery, logFileName, uniqueId, context, lastEvaluatedKey);
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - History fetched successfully.`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(
          200,
          'History fetched successfully.',
          chatDetails
        ))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - ❌ Error in getConversationHistory: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: CommonMethod.responseGenerator(500, error.message)
      // };
      throw error;
    }
  },

  // GET /history/messages/:id
  async getUserMessages(request, context) {
    let FILE_NAMES = CommonMethod.getFileNameForLog();
    const logFileName = FILE_NAMES['HISTORY_FILE'];
    const uniqueId = Date.now();
    await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Process started for get the user's messages`, logFileName);

    let id;

    if (request.params && typeof request.params.restOfPath) {
       const restOfPath = request.params?.restOfPath || '';
        const match = restOfPath.match(/messages\/([^\/]+)/);
        id = match ? match[1] : null;
    }

    if (!id) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Conversation ID is required.`, logFileName);
      return {
        status: 400,
        body: JSON.stringify(CommonMethod.responseGenerator(400, 'Conversation ID is required.'))
      };
    }

    try {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Params for fetch data : id=${id}`, logFileName);
      const messageDetails = await historyService.getUserMessages(id, logFileName, uniqueId, context);
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Messages fetched successfully.`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'Messages fetched successfully.', messageDetails))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - ❌ Error in getUserMessages: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // POST /history/export/:id
  async exportUserMessages(request, context) {
    let FILE_NAMES = CommonMethod.getFileNameForLog();
    const logFileName = FILE_NAMES['HISTORY_FILE'];
    const uniqueId = Date.now();
    await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Process start for export user messages`, logFileName);

    let id;
    if (request.params && typeof request.params.restOfPath) {
       const restOfPath = request.params?.restOfPath || '';
        const match = restOfPath.match(/export\/([^\/]+)/);
        id = match ? match[1] : null;
    }

    if (!id) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Conversation ID is required.`, logFileName);
      return {
        status: 400,
        body: JSON.stringify(CommonMethod.responseGenerator(400, 'Conversation ID is required.'))
      };
    }

    try {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Params for export user messages : id = ${id}`, logFileName);
      const response = await historyService.exportUserMessages(id, logFileName, uniqueId, context);
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - UserMessages exported successfully.`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'UserMessages Exported successfully.', response))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - ❌ Error in exportUserMessages: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // DELETE /history/delete
  async deleteConversationHistory(request, context) {
    let FILE_NAMES = CommonMethod.getFileNameForLog();
    const logFileName = FILE_NAMES['HISTORY_FILE'];
    const uniqueId = Date.now();
    await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Process start for export delete conversation history.`, logFileName);

    let data = {};
    if (request.query && typeof request.query.get === 'function') {
      data.id = request.query.get('id');
      data.botId = request.query.get('botId');
    }

    if (!data.id) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Conversation ID is required.`, logFileName);
      return {
        status: 400,
        body: JSON.stringify(CommonMethod.responseGenerator(400, 'Conversation ID is required.'))
      };
    }

    try {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Deleting conversation history for user id: ${data.id}`, logFileName);
      await historyService.deleteConversationHistory(data, logFileName, uniqueId, context);
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Conversation history deleted successfully.`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'Conversation history deleted successfully.'))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error in deleteConversationHistory: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  }
};
