const dashboardController = require('../../common/controllers/dashboard-controller');
const AuthenticationMiddleware = require('../../common/middleware/auth-middleware');
// Helper to run middleware in Azure Functions style
async function runMiddlewares(middlewares, req, ctx) {
    let idx = 0;
    let result;
    const next = async () => {
        if (idx < middlewares.length) {
            const mw = middlewares[idx++];
            result = await mw(req, ctx, next);
            if (result && result.status) {
                // If middleware returns an error object, stop and return it
                return result;
            }
        }
    };
    result = await next();
    return result;
}

module.exports = async (request, context) => {
    context.log('Handler Invoked');
    context.log(`Request URL: ${request.url}`);

    const url = request.url;

    // /details GET (protected)
    if (url.includes('/details') && request.method === 'GET') {
        const error = await runMiddlewares([AuthenticationMiddleware], request, context);
        if (error) return error;
        return await dashboardController.getDashboardData(request, context);
    }

    // Default: route not found
    return {
        status: 404,
        body: JSON.stringify({ status: 404, message: 'Route not found.', result: null })
    };
};