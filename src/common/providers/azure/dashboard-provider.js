const { CosmosClient } = require('@azure/cosmos');
const { BlobServiceClient } = require('@azure/storage-blob');
const dashboardProvider = require('../../interfaces/dashboard-provider');
const dayjs = require('dayjs');
const customParseFormat = require('dayjs/plugin/customParseFormat');
dayjs.extend(customParseFormat);
const CommonMethod = require('../../utills/common-method');

class AzureDashboardProvider extends dashboardProvider {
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

  async _getCount(container, query, parameters = []) {
    const { resources } = await container.items.query({ query, parameters }).fetchAll();
    return resources[0] || 0;
  }

  async getDashboardData(data, logFileName = 'dashboard-file', uniqueId, context) {
    try {
      // Validate required parameters

      context.log("dashboard data", data)
      if (!data.get('params[startDate]') || !data.get('params[endDate]')) {
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Invalid parameters: startDate or endDate is missing`, logFileName);
        let error = new Error('Invalid parameters: startDate or endDate is missing');
        error.isCustom = true;
        throw error;
      }

      // Parse input dates (assumed MM/DD/YYYY) and convert to YYYY-MM-DD format
      const startDateParts = (data.get('params[startDate]')).split('/');
      const endDateParts = (data.get('params[endDate]')).split('/');
      const startDateStr = `${startDateParts[2]}-${startDateParts[0]}-${startDateParts[1]}`;
      const endDateStr = `${endDateParts[2]}-${endDateParts[0]}-${endDateParts[1]}`;

      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Received payload: ${data.params}`, logFileName);
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Parsed startDate: ${startDateStr}, endDate: ${endDateStr}`, logFileName);

      // Convert to ISO strings for Cosmos DB queries
      const startDate = new Date(startDateStr + "T00:00:00.000Z").toISOString();
      const endDate = new Date(endDateStr + "T23:59:59.999Z").toISOString();
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Converted to ISO -> startDate: ${startDate}, endDate: ${endDate}`, logFileName);

      // Get Cosmos DB container
      const container = await this._getContainer();
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Acquired Cosmos DB container`, logFileName);

      // Prepare queries for counts
      const activeLeadsCountQuery = `
        SELECT VALUE COUNT(1) 
        FROM c 
        WHERE c.status = @status 
        AND c.date >= @startDate AND c.date <= @endDate
      `;
      const completedLeadsCountQuery = `
        SELECT VALUE COUNT(1) 
        FROM c 
        WHERE c.status = @status 
        AND c.date >= @startDate AND c.date <= @endDate
      `;
      const totalLeadsCountQuery = `
        SELECT VALUE COUNT(1) 
        FROM c 
        WHERE c.date >= @startDate AND c.date <= @endDate
      `;

      // Prepare query parameters
      const params = [
        { name: '@startDate', value: startDate },
        { name: '@endDate', value: endDate }
      ];

      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Executing count queries`, logFileName);

      // Get active leads count
      const activeLeadsCount = await this._getCount(
        container,
        activeLeadsCountQuery,
        [{ name: '@status', value: 'active' }, ...params]
      );
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Active leads count: ${activeLeadsCount}`, logFileName);

      // Get completed leads count
      const completedLeadsCount = await this._getCount(
        container,
        completedLeadsCountQuery,
        [{ name: '@status', value: 'inactive' }, ...params]
      );
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Completed leads count: ${completedLeadsCount}`, logFileName);

      // Get total leads count
      const totalLeadsCount = await this._getCount(
        container,
        totalLeadsCountQuery,
        params
      );
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Total leads count: ${totalLeadsCount}`, logFileName);

      // Query for chat durations and related fields
      const chatDurationQuery = `
        SELECT c.date, c.endDate, c.averageChatDuration, c.longestChatDuration, c.querySuccessRate FROM c 
        WHERE (c.date >= @startDate OR c.endDate >= @startDate)
        AND (c.date <= @endDate OR c.endDate <= @endDate)
      `;
      const { resources: chatDuration } = await container.items
        .query({ query: chatDurationQuery, parameters: params })
        .fetchAll();
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Fetched ${chatDuration.length} chat duration records`, logFileName);

      // Query for all lead dates
      const allLeadDatesQuery = `
        SELECT c.date FROM c 
        WHERE c.date >= @startDate AND c.date <= @endDate
      `;
      const { resources: allLeadDatesDocs } = await container.items
        .query({ query: allLeadDatesQuery, parameters: params })
        .fetchAll();
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Fetched ${allLeadDatesDocs.length} leads date records`, logFileName);

      // Prepare allLeadDates array for charting
      const allLeadDates = allLeadDatesDocs
        .map(doc => dayjs(doc.date).format('YYYY-MM-DD'))
        .filter(dateStr => !!dateStr);
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Prepared allLeadDates array with ${allLeadDates.length} dates`, logFileName);

      // Calculate durations and aggregate stats
      let totalDuration = 0;
      let validDocuments = 0;
      let longestDuration = 0;
      let querySuccessRate = 0;

      chatDuration.forEach(doc => {
        // Sum up averageChatDuration
        if (doc.averageChatDuration !== undefined) {
          totalDuration += doc?.averageChatDuration;
        }
        validDocuments++;
        // Sum up querySuccessRate
        querySuccessRate = Number(querySuccessRate) + doc?.querySuccessRate || 0;
        // Track the longest chat duration
        if (doc?.longestChatDuration > longestDuration) longestDuration = doc?.longestChatDuration;
      });
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Processed durations: validDocuments=${validDocuments}, totalDuration=${totalDuration}s, longestDuration=${longestDuration}`, logFileName);

      // Prepare chart labels and data
      const start = dayjs(startDateStr);
      const end = dayjs(endDateStr);
      const diffDays = end.diff(start, 'day') + 1;

      let timeSeriesLabels = [];
      let timeSeriesData = [];

      // Aggregate by day if <= 90 days, else by month
      if (diffDays <= 90) {
        // Daily aggregation
        for (let d = start; d.isBefore(end) || d.isSame(end); d = d.add(1, 'day')) {
          timeSeriesLabels.push(d.format('MM/DD/YYYY'));  // Format dates as MM/DD/YYYY
        }
        timeSeriesData = timeSeriesLabels.map(label => {
          return allLeadDates.filter(date => dayjs(date).format('MM/DD/YYYY') === label).length;
        });
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Generated daily aggregation for ${diffDays} days`, logFileName);

      } else {
        // Monthly aggregation
        function getMonthsBetween(startM, endM) {
          const months = [];
          for (let m = startM.startOf('month'); m.isBefore(endM) || m.isSame(endM); m = m.add(1, 'month')) {
            months.push(m.format('MM/YYYY'));
          }
          return months;
        }
        timeSeriesLabels = getMonthsBetween(start, end);
        const monthCounts = {};
        allLeadDates.forEach(dateStr => {
          const month = dayjs(dateStr).format('MM/YYYY');
          monthCounts[month] = (monthCounts[month] || 0) + 1;
        });
        timeSeriesData = timeSeriesLabels.map(month => monthCounts[month] || 0);
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Generated monthly aggregation`, logFileName);
      }

      // Calculate average duration
      const averageDuration = validDocuments > 0 ? totalDuration / validDocuments : 0;

      // Prepare the dashboard data object
      const dashboardData = {
        activeLeadsCount,
        completedLeadsCount,
        totalLeadsCount,
        averageDuration,
        longestDuration,
        querySuccessRate,
        chartData: {
          labels: timeSeriesLabels,
          datasets: [
            {
              label: diffDays <= 90 ? "Leads by Day" : "Leads by Month",
              data: timeSeriesData,
              borderColor: "#d42339",
              fill: false,
              tension: 0.4,
            }
          ],
        },
      };

      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Successfully generated dashboard data`, logFileName);

      context.log('Dashboard data generated successfully:', dashboardData);
      return dashboardData;
    } catch (error) {
      await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error in getDashboardData: ${error.message}`, logFileName);
      context.error('Error fetching leads:', error);
      throw error;
    }
  }
  
}

module.exports = AzureDashboardProvider;