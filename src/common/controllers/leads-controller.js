const leadsService = require('../services/leads-service');
const CommonMethod = require('../utills/common-method');

module.exports = {
  // GET /leads-list
  async getLeads(request, context) {
    let FILE_NAMES = CommonMethod.getFileNameForLog();
    const logFileName = FILE_NAMES['LEAD_FILE'];
    const uniqueId = Date.now();
    await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Process Started for get the Leads data.`, logFileName);

    context.log("data", request.query);

    let id, page, itemsPerPage, searchQuery, lastEvaluatedKey;
    if (request.query && typeof request.query.get === 'function') {
      id = request.query.get('id');
      page = request.query.get('page');
      itemsPerPage = request.query.get('itemsPerPage');
      searchQuery = request.query.get('searchQuery');
      lastEvaluatedKey = request.query.get('lastEvaluatedKey');
    }   
    const pageNo = parseInt(page) || 1;
    const perPage = parseInt(itemsPerPage) || 10;

    if (!id) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} -  Bot ID is required.`, logFileName);
      return {
        status: 400,
        body: CommonMethod.responseGenerator(400, 'Bot ID is required.')
      };
    }

    try {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} -  Received params: id=${id}, pageNo=${pageNo}, perPage=${perPage}, searchQuery=${searchQuery}, lastEvaluatedKey=${lastEvaluatedKey}`, logFileName);
      const leads = await leadsService.getLeads(id, pageNo, perPage, searchQuery, logFileName, uniqueId, context, lastEvaluatedKey);
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} -  Leads fetched successfully.`, logFileName);
        context.log("leads 2222222222222", leads);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(
            200,
            'Leads fetched successfully.',
            leads?.data || [],
            leads?.page || 0,
            leads?.size || 0,
            leads?.totalCount || 0,
            leads.lastEvaluatedKey || null
        ))
        };
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} -   Error in getLeads: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: CommonMethod.responseGenerator(500, error.message)
      // };
      throw error; // Re-throw the error to be handled by the global error handler
    }
  },

  // GET /export-leads/:id
  async exportLeads(request, context) {
    let FILE_NAMES = CommonMethod.getFileNameForLog();
    const logFileName = FILE_NAMES['LEAD_FILE'];
    const uniqueId = Date.now();
    await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Process Started for export the Leads data.`, logFileName);

    try {
      // Extract id from route
      const match = request.url.match(/\/export-leads\/([^/?]+)/);
      const id = match ? match[1] : null;
      context.log("id", id);
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} -  Received Bot ID: ${id}`, logFileName);
      const exportData = await leadsService.exportLeads(id, logFileName, uniqueId, context); // pass context
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} -  Leads exported successfully.`, logFileName);

      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'Leads exported successfully.', {
          csvContent: exportData.csvContent,
          fileName: exportData.fileName
        }))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} -   Error in exportLeads: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // DELETE /delete-lead
  async deleteLead(request, context) {
    let FILE_NAMES = CommonMethod.getFileNameForLog();
    const logFileName = FILE_NAMES['LEAD_FILE'];
    const uniqueId = Date.now();
    await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Process Started for delete the Lead data.`, logFileName);

    try {
      const data = request.query || {};
      context.log("data", data);
      if (!data.get('id')) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Lead ID is required.`, logFileName);
        return {
          status: 400,
          body: JSON.stringify(CommonMethod.responseGenerator(400, 'Lead ID is required.'))
        };
      }

      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Received Lead ID: ${data.get('id')}`, logFileName);
      const result = await leadsService.deleteLead(data, logFileName, uniqueId, context); // pass context

      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Lead deleted successfully.`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'Lead deleted successfully.', result))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error in delete Lead: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  }
};
