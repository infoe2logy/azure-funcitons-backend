const dashboardService = require('../../common/services/dashboard-service');
const CommonMethod = require('../../common/utills/common-method');

class DashboardController {
    async getDashboardData(request, context) {
        const FILE_NAMES = CommonMethod.getFileNameForLog();
        const logFileName = FILE_NAMES['DASHBOARD_FILE'];
        const uniqueId = Date.now();
        await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Process Started for get the DashboardData.`, logFileName);

        try {
            const data = request.query;
            await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Received query params: ${data}`, logFileName);
            const leads = await dashboardService.getDashboardData(data, logFileName, uniqueId, context);
            await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Dashboard details fetched successfully.`, logFileName);
            const response = CommonMethod.responseGenerator(200, 'Dashboard details fetched successfully.', leads);
            return { body: JSON.stringify(response) };
        } catch (error) {
            await CommonMethod.writeNewLog(`\n Process ID - ${uniqueId} - Error in getDashboardData: ${error.message}`, logFileName);
            const response = CommonMethod.responseGenerator(500, error.message, null);
            // return { status: 500, body: JSON.stringify(response) };
            throw error;
        }
    }

    // Future functions can be added here as new async methods
}

module.exports = new DashboardController();