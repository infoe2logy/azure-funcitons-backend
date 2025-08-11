
const BotConfigurationController = require('../../common/controllers/bot-configuration-controller');
const AuthenticationMiddleware = require('../../common/middleware/auth-middleware');
async function runMiddlewares(middlewares, req, ctx) {
    let idx = 0;
    let result;
    const next = async () => {
        if (idx < middlewares.length) {
            const mw = middlewares[idx++];
            result = await mw(req, ctx, next);
            if (result && result.status) {
                return result;
            }
        }
    };
    result = await next();
    return result;
}

module.exports = async (request, context) => {
    context.log('Bot Configuration Handler Invoked');
    context.log(`Request URL: ${request.url}`);

    const url = request.url;
    const method = request.method;

    // /details GET (protected)
    if (url.includes('/details') && method === 'GET') {
        const error = await runMiddlewares([AuthenticationMiddleware], request, context);
        if (error) return error;
        return await BotConfigurationController.getConfigurationDetails(request, context);
    }

    // /update-details/:id/:pageName POST (protected)
    if (url.match(/\/update-details\/([\w-]+)\/([\w-]+)/) && method === 'POST') {
        const error = await runMiddlewares([AuthenticationMiddleware], request, context);
        if (error) return error;
        return await BotConfigurationController.updateConfigurationDetails(request, context);
    }

    // /get-model-api-key POST (protected)
    if (url.includes('/get-model-api-key') && method === 'POST') {
        const error = await runMiddlewares([AuthenticationMiddleware], request, context);
        if (error) return error;
        return await BotConfigurationController.getModelAPIKey(request, context);
    }

    // Default: route not found
    return {
        status: 404,
        body: JSON.stringify({ status: 404, message: 'Route not found.', result: null })
    };
};
