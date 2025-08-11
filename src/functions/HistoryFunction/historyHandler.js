const historyController = require('../../common/controllers/history-controller');
const AuthenticationMiddleware = require('../../common/middleware/auth-middleware');
const WidgetAuthMiddleware = require('../../common/middleware/widget-auth-middleware');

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
    context.log('History Handler Invoked');
    context.log(`Request URL: ${request.url}`);

    const url = request.url;
    const method = request.method;

    // /history/list/:id GET (protected)
    const listMatch = url.match(/\/list\/([^\/]+)/);
    if (listMatch && method === 'GET') {
        const error = await runMiddlewares([AuthenticationMiddleware], request, context);
        if (error) return error;
        return await historyController.getConversationHistory(request,  context);
    }

    // /history/messages/:id GET (protected)
    const messagesMatch = url.match(/\/messages\/([^\/]+)/);
    if (messagesMatch && method === 'GET') {
        const error = await runMiddlewares([AuthenticationMiddleware], request, context);
        if (error) return error;
        return await historyController.getUserMessages(request, context);
    }

    // /history/export/:id POST (protected)
    const exportMatch = url.match(/\/export\/([^\/]+)/);
    if (exportMatch && method === 'POST') {
        const error = await runMiddlewares([AuthenticationMiddleware], request, context);
        if (error) return error;
        return await historyController.exportUserMessages(request, context);
    }

    // /history/delete DELETE (protected)
    if (url.includes('/delete') && method === 'DELETE') {
        const error = await runMiddlewares([WidgetAuthMiddleware], request, context);
        if (error) return error;
        return await historyController.deleteConversationHistory(request, context);
    }

    // Default: route not found
    return {
        status: 404,
        body: { status: 404, message: 'Route not found.', result: null }
    };
};