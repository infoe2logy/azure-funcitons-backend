
const { CosmosClient } = require('@azure/cosmos');
const { BlobServiceClient } = require('@azure/storage-blob');
// const AWSLeadsProvider = require('../../providers/aws/leads-provider');
const LeadsProvider = require('../../interfaces/leads-provider');
const dayjs = require('dayjs');
const CommonMethod = require('../../utills/common-method');

class AzureLeadsProvider extends LeadsProvider {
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
      // console.log(`Container "${this.containerName}" already exists.`);
    } catch (error) {
      if (error.code === 404) {
        // Container does not exist
      } else {
        throw error;
      }
    }
    return container;
  }

  async getLeads(id, pageNo, perPage, searchQuery, logFileName = 'leads-file', uniqueId, context) {
    try {
      if (!id) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Bot ID is required`, logFileName);
        let error = new Error('Bot ID is required');
        error.isCustom = true;
        throw error;
      }

      const botID = id || '1';
      const container = await this._getContainer();
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Acquired Cosmos DB container for Bot ID: ${botID}`, logFileName);

      const baseParams = [
        { name: '@botId', value: botID },
        { name: '@isPreChat', value: true }
      ];

      let countQueryText = {
        query: 'SELECT VALUE COUNT(1) FROM c WHERE c.botId = @botId AND c.isPreChat = @isPreChat',
        parameters: baseParams.slice(),
      };

      let querySpec = {
        query: 'SELECT * FROM c WHERE c.botId = @botId AND c.isPreChat = @isPreChat',
        parameters: baseParams.slice(),
      };

      if (searchQuery) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Search query detected : ${searchQuery}`, logFileName);
        const isoDatePrefix = CommonMethod.toISODatePrefix(searchQuery.trim());
        if (isoDatePrefix) {
          const searchClause = ' AND STARTSWITH(c.date, @searchDate)';
          countQueryText.query += searchClause;
          countQueryText.parameters.push({ name: '@searchDate', value: isoDatePrefix });

          querySpec.query += searchClause;
          querySpec.parameters.push({ name: '@searchDate', value: isoDatePrefix });
          await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Date search applied with prefix: ${isoDatePrefix}`, logFileName);
        } else {
          const searchClause = ' AND (CONTAINS(c.customText1Answer, @searchQuery) OR CONTAINS(c.customText2Answer, @searchQuery) OR CONTAINS(c.customText3Answer, @searchQuery) OR CONTAINS(c.customText4Answer, @searchQuery) OR CONTAINS(c.customText5Answer, @searchQuery))';
          countQueryText.query += searchClause;
          countQueryText.parameters.push({ name: '@searchQuery', value: searchQuery });

          querySpec.query += searchClause;
          querySpec.parameters.push({ name: '@searchQuery', value: searchQuery });
          await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - General search applied for query: ${searchQuery}`, logFileName);
        }
      }

      querySpec.query += ' ORDER BY c.date DESC OFFSET @offset LIMIT @limit';
      querySpec.parameters.push(
        { name: '@offset', value: (pageNo - 1) * perPage },
        { name: '@limit', value: perPage }
      );

      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Query prepared for fetching leads`, logFileName);

      const { resources: count } = await container.items.query(countQueryText).fetchAll();
      const { resources: items } = await container.items.query(querySpec).fetchAll();
      context.log("items", items);

      const totalCount = count[0] || 0;
      const size = Math.ceil(totalCount / perPage);

      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Total leads count: ${totalCount}`, logFileName);
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Leads fetched successfully for page ${pageNo} with size ${perPage}`, logFileName);
      

      return {
        data: items,
        totalCount,
        page: pageNo,
        size,
      };

    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error in getLeads: ${error.message}`, logFileName);
      throw error;
    }
  }

  async exportLeads(id, logFileName = 'leads-file', uniqueId) {
    try {
      if (!id) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Bot ID is required`, logFileName);
        let error = new Error('Bot ID is required');
        error.isCustom = true;
        throw error;
      }

      const botID = id || '1';
      const container = await this._getContainer();
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Acquired Cosmos DB container.`, logFileName);

      const querySpec = {
        query: `SELECT c.customText1Answer, c.customText2Answer, c.customText3Answer, c.customText4Answer, c.customText5Answer, c.date
                FROM c WHERE c.botId = @botId AND c.isPreChat = @isPreChat`,
        parameters: [
          { name: '@botId', value: botID },
          { name: '@isPreChat', value: true }
        ]
      };

      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Query prepared for exporting leads`, logFileName);

      const { resources: leads } = await container.items.query(querySpec).fetchAll();
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Leads fetched successfully for export`, logFileName);

      const rows = [["Field 1", "Field 2", "Field 3", "Field 4", "Field 5", "Date"]];
      leads.forEach((item) => {
        rows.push([
          item.customText1Answer || "",
          item.customText2Answer || "",
          item.customText3Answer || "",
          item.customText4Answer || "",
          item.customText5Answer || "",
          item.date ? dayjs(item.date).format("DD/MM/YYYY, h:mm A") : "",
        ]);
      });

      const csvContent = rows
        .map((row) =>
          row.map((field) => `"${String(field).replace(/"/g, '""')}"`).join(",")
        )
        .join("\n");

      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - CSV content generated successfully`, logFileName);

      return { csvContent, fileName: "leads.csv" };
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error in exportLeads: ${error.message}`, logFileName);
      throw error;
    }
  }

  async deleteLead(data, logFileName = 'leads-file', uniqueId, context) {
    try {
        context.log("data", data);
      const id = data.get('id');
      context.log("id", id);
      if (!id) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Lead ID is required`, logFileName);
        let error = new Error('Lead ID is required');
        error.isCustom = true;
        throw error;
      }

      const botId = data.get('botId');
      if (!botId) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Bot ID is required`, logFileName);
        const error = new Error('Bot ID is required');
        error.isCustom = true;
        throw error;
      }

      const partitionKey = botId;
      const documentId = id;

      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Preparing to delete lead with ID: ${documentId} for Bot ID: ${botId}`, logFileName);

      const container = await this._getContainer();


      const { resource: deletedItem } = await container.item(documentId, partitionKey).delete();
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Lead with ID: ${documentId} deleted successfully`, logFileName);

      return { success: true, message: "Lead deleted successfully" };
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error in deleteLead: ${error.message}`, logFileName);
      throw error;
    }
  }
}

module.exports = AzureLeadsProvider;
