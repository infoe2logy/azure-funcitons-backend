const leadsController = require('../../common/controllers/leads-controller');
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
    context.log('Leads Handler Invoked');
    context.log(`Request URL: ${request.url}`);

    const url = request.url;
    const method = request.method;

    // /leads-list GET (protected)
    if (url.includes('/leads-list') && method === 'GET') {
        const error = await runMiddlewares([AuthenticationMiddleware], request, context);
        if (error) return error;
        context.log('Processing /leads-list GET request');
        return await leadsController.getLeads(request, context);
    }

    // /export-leads/:id GET (protected)
    if (url.match(/\/export-leads\/(\w+)/) && method === 'GET') {
        const error = await runMiddlewares([AuthenticationMiddleware], request, context);
        if (error) return error;
        return await leadsController.exportLeads(request, context);
    }

    // /delete-lead DELETE (protected)
    if (url.includes('/delete-lead') && method === 'DELETE') {
        const error = await runMiddlewares([AuthenticationMiddleware], request, context);
        if (error) return error;
        return await leadsController.deleteLead(request, context);
    }

    // Default: route not found
    return {
        status: 404,
        body: JSON.stringify({ status: 404, message: 'Route not found.', result: null })
    };
};
