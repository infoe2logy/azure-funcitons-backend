const StorageController = require('../../common/controllers/storage-controller');
const StorageMiddleware = require('../../common/middleware/storage-middleware');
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
    const url = request.url;
    const method = request.method;

    context.log(`Request URL: ${url}, Method: ${method}`);


   if (url.includes('/upload-file/') && method === 'POST') {
        const params = request.params || {};
        context.log('Request Parameters:', params);
        let botId = null;
        if (params.restOfPath) {
            const match = params.restOfPath.match(/upload-file\/([a-f0-9\\-]+)/i);
            if (match && match[1]) {
                botId = match[1];
            }
        }

        const formData = await request.formData();
        const body = {};
        const files = [];

        for (const [key, value] of formData.entries()) {
            if (key === 'files') {
                files.push({
                    originalname: value.name,
                    mimetype: value.type,
                    size: value.size,
                    buffer: Buffer.from(await value.arrayBuffer())
                });
            } else if (key.startsWith('names')) {
                if (!body.names) body.names = [];
                body.names.push(value);
            } else if (key === 'source' || /^source\[\d+\]$/.test(key)) {
                if (!body.sources) body.sources = [];
                body.sources.push(value === 'true');
            } else {
                body[key] = value;
            }
        }

        context.log('Parsed Body:', body);
        context.log('Parsed Files:', files);

        // Pass body and files to middleware and controller
        const error = await runMiddlewares([
            AuthenticationMiddleware,
            async (req, ctx, next) => StorageMiddleware.validateStorage(body, files, ctx, next)
        ], request, context);

        if (error) return error;

        return await StorageController.uploadFile(body, files, botId, context);
    }


    // /knowledge-base/list/:botId GET
    if (url.match(/\/list\/([^\/]+)/) && method === 'GET') {

        const error = await runMiddlewares([
            AuthenticationMiddleware,
            StorageMiddleware.validateKnowledgebaseList
        ], request, context);
        if (error) return error;
        return await StorageController.getKnowledgeBaseList(request, context);
    }

    // /knowledge-base/website-sitemap/upload-file POST
    if (url.includes('/website-sitemap/upload-file') && method === 'POST') {
        const body = await request.json();
        context.log('Request Body:', body);

        const error = await runMiddlewares([
            AuthenticationMiddleware, // receives request and context
            async (req, ctx, next) => StorageMiddleware.validateUrl(body, ctx, next)
        ], request, context);

        if (error) return error;

        return await StorageController.websiteDataUploadFile(body, context);
    }


    // /knowledge-base/scrap-url-data POST
    if (url.includes('/scrap-url-data') && method === 'POST') {
        // No authentication or validation middleware
        return await StorageController.scrapUrlData(request, context);
    }

    // /knowledge-base/sitemap/upload-file POST
    if (url.includes('/sitemap/upload-file') && method === 'POST') {
        const body = await request.json();
        context.log('Sitemap Upload Request Body:', body);

        const error = await runMiddlewares([
            AuthenticationMiddleware,
            async (req, ctx, next) => StorageMiddleware.validateSiteMapUrl(body, ctx, next)
        ], request, context);

        if (error) return error;

        return await StorageController.siteMapDataUploadFile(body, context);
    }


   // /knowledge-base/question-answer/:botId POST
    if (url.match(/\/question-answer\/([^\/]+)/) && method === 'POST') {
        const body = await request.json();
        context.log('Question & Answer Request Body:', request);

        // Extract botId from the path
        let botId = null;
        const match = url.match(/\/question-answer\/([^\/]+)/);
        if (match && match[1]) {
            botId = match[1];
        }   
        context.log('Extracted botId:', botId);

        const error = await runMiddlewares([
            AuthenticationMiddleware,
            async (req, ctx, next) => StorageMiddleware.validateQuestionAndAnswer(body, ctx, next)
        ], request, context);

        if (error) return error;

        // Pass botId to the controller if needed
        return await StorageController.createQuestionAndAnswerKnowledgeBase(botId, body, context);
    }


    // /knowledge-base/delete-data DELETE
    if (url.includes('/delete-data') && method === 'DELETE') {
        const error = await runMiddlewares([
            AuthenticationMiddleware,
            StorageMiddleware.validateKnowledebaseData
        ], request, context);
        if (error) return error;
        return await StorageController.deleteKnowledgebaseData(request, context);
    }

    // /knowledge-base/website/refresh-content POST
    if (url.includes('/website/refresh-content') && method === 'POST') {
        const body = await request.json();
        context.log('Website Refresh Content Request Body:', body);

        const error = await runMiddlewares([
            AuthenticationMiddleware, // Uncomment if needed
            async (req, ctx, next) => StorageMiddleware.validateRefreshWebsiteData(body, ctx, next)
        ], request, context);

        if (error) return error;

        return await StorageController.websiteRefreshData(body, context);
    }


    // /knowledge-base/sitemap/refresh-content POST
    if (url.includes('/sitemap/refresh-content') && method === 'POST') {
        const body = await request.json();
        context.log('Sitemap Refresh Content Request Body:', body);

        const error = await runMiddlewares([
            AuthenticationMiddleware,
            async (req, ctx, next) => StorageMiddleware.validateRefreshWebsiteData(body, ctx, next)
        ], request, context);

        if (error) return error;

        return await StorageController.siteMapRefreshData(body, context);
    }


   // /knowledge-base/change-expose-source POST
    if (url.includes('/change-expose-source') && method === 'POST') {
        const body = await request.json();
        context.log('Change Expose Source Request Body:', body);

        const error = await runMiddlewares([
            AuthenticationMiddleware,
            async (req, ctx, next) => StorageMiddleware.validateExposeSource(body, ctx, next)
        ], request, context);

        if (error) return error;

        return await StorageController.changeExposeSource(body, context);
    }


    // Default: route not found
    return {
        status: 404,
        body: { status: 404, message: 'Route not found.', result: null }
    };
};
