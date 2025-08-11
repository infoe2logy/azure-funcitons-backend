const Joi = require('joi');
const CommonMethod = require('../utills/common-method');

class StorageMiddleware {
    validateStorage() {
        // Supports both (context, request) and (body, files, context, next) signatures
        return async function (...args) {
            let body, files, context;
            // Detect signature
            if (args.length === 4) {
                // (body, files, context, next)
                [body, files, context] = args;
            } else {
                // (context, request)
                [context, request] = args;
                body = request.body;
                files = request.files;
            }

            context.log('step-2');

            const fileValidationSchema = Joi.object({
                originalname: Joi.string().required().messages({
                    "any.required": "File name is required",
                }),
                mimetype: Joi.string().valid(
                    "application/pdf",
                    "text/csv",
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    "text/plain",
                    "application/xml"
                ).required().messages({
                    "any.required": "File type is required",
                    "any.only": "Invalid file type. Only PDF, CSV, DOCX, XML and TXT files are allowed",
                }),
                size: Joi.number().max(100 * 1024 * 1024).required().messages({
                    "any.required": "File size is required",
                    "number.max": "File size must be less than 100MB",
                }),
            });

            const validateFiles = (files) => {
                return Joi.array().items(fileValidationSchema).required().validate(files);
            };

            const { error: fileError } = validateFiles(files);

            if (fileError) {
                context.res = {
                    status: 400,
                    body: CommonMethod.responseGenerator(400, fileError?.details[0]?.message)
                };
                return;
            }
            const schema = Joi.object({
                sourceType: Joi.string().required(),
                names: Joi.array().items(Joi.string()).required(),
                source: Joi.array().items(Joi.boolean()).optional(),
            });

            const { error } = schema.validate(body);
            if (error) {
                context.res = {
                    status: 400,
                    body: CommonMethod.responseGenerator(400, 'All field required to upload files.')
                };
                return;
            }
            if (context.done) context.done();
        };
    }

    validateKnowledgebaseList() {
        return async function (context, request) {
            const params = request.params || {};
            if (!params.botId && params.restOfPath) {
                const match = params.restOfPath.match(/list\/([a-f0-9\-]+)/i);
                if (match && match[1]) {
                    params.botId = match[1];
                }
            }
            const schema = Joi.object({
                botId: Joi.string().required().messages({
                    'any.required': 'Bot-Id is required.',
                }),
                // prechatdata : Joi.object
            });
            const { error } = schema.validate(params);
            if (error) {
                context.res = {
                    status: 400,
                    body: CommonMethod.responseGenerator(400, error.message)
                };
                return;
            }
            if (context.done) context.done();
        };
    }

    validateUrl() {
        return async function (body, context, next) {
            let schema = Joi.object({
                botId: Joi.string().required().messages({
                    'any.required': 'botId is required.',
                }),
                url: Joi.string().uri().required().messages({
                    'string.uri': 'Website URL must be a valid URI',
                    'any.required': 'Website URL is required'
                }),
                frequency: Joi.string().required().messages({
                    'any.required': 'Frequency is required'
                }),
                type: Joi.string().required().messages({
                    'any.required': 'Type is required'
                }),
                enableSource: Joi.boolean().required().messages({
                    'any.required': 'source is required'
                }),
                date: Joi.number().optional(),
                time: Joi.string().optional(),
                day: Joi.string().optional()
            });

            const { error } = schema.validate(body);

            if (error) {
                context.res = {
                    status: 400,
                    body: CommonMethod.responseGenerator(400, error.message)
                };
                return;
            }
            if (context.done) context.done();
        };
    }

    validateSiteMapUrl() {
        return async function (body, context, next) {
            let schema = Joi.object({
                botId: Joi.string().required().messages({
                    'any.required': 'botId is required.',
                }),
                url: Joi.string()
                    .uri({ allowRelative: false })
                    .pattern(/\.xml$/, 'XML file')
                    .required()
                    .messages({
                        'string.uri': '"xmlUrl" must be a valid URL (e.g., https://example.com/sitemap.xml)',
                        'string.pattern.base': '"xmlUrl" must end with ".xml"',
                        'any.required': '"xmlUrl" is a required field and cannot be empty',
                    }),
                frequency: Joi.string().required().messages({
                    'any.required': 'Frequency is required'
                }),
                type: Joi.string().required().messages({
                    'any.required': 'Type is required'
                }),
                enableSource: Joi.boolean().required().messages({
                    'any.required': 'source is required'
                }),
                date: Joi.number().optional(),
                time: Joi.string().optional(),
                day: Joi.string().optional()
            });

            const { error } = schema.validate(body);

            if (error) {
                context.res = {
                    status: 400,
                    body: CommonMethod.responseGenerator(400, error.message)
                };
                return;
            }
            if (context.done) context.done();
        };
    }

    validateKnowledebaseData() {
        return async function (context, request) {
            if (context.done) context.done();
        };
    }

    validateQuestionAndAnswer() {
        return async function (body, context, next) {
            let schema = Joi.object({
                question: Joi.string().required().messages({
                    'any.required': 'question is required.',
                }),
                answer: Joi.string().required().messages({
                    'any.required': 'answer is required.'
                }),
                type: Joi.string().required().messages({
                    'any.required': 'Type is required.'
                })
            });

            const { error } = schema.validate(body);

            if (error) {
                context.res = {
                    status: 400,
                    body: CommonMethod.responseGenerator(400, error.message)
                };
                return;
            }
            if (context.done) context.done();
        };
    }

    validateRefreshWebsiteData() {
        return async function (body, context, next) {
            let schema = Joi.object({
                id: Joi.string().required().messages({
                    'any.required': 'id is required.',
                }),
                url: Joi.string().uri().required().messages({
                    'string.uri': 'Website URL must be a valid URI',
                    'any.required': 'Website URL is required'
                }),
                partitionKey: Joi.alternatives().try(Joi.string(), Joi.object()).required().messages({
                    'string.partitionKey': 'partitionKey must be a valid partitionKey',
                    'any.required': 'partitionKey is required'
                }),
                isZipUrl: Joi.boolean().optional()
            });

            const { error } = schema.validate(body);

            if (error) {
                context.res = {
                    status: 400,
                    body: CommonMethod.responseGenerator(400, error.message)
                };
                return;
            }
            if (context.done) context.done();
        };
    }

    validateExposeSource() {
        return async function (body, context, next) {
            let schema = Joi.object({
                id: Joi.string().required().messages({
                    'any.required': 'id is required.',
                }),
                partitionKey: Joi.alternatives().try(Joi.string(), Joi.object()).required().messages({
                    'string.partitionKey': 'partitionKey must be a valid partitionKey',
                    'any.required': 'partitionKey is required'
                }),
                enableSource: Joi.boolean().required().messages({
                    'any.required': 'source is required'
                }),
            });

            const { error } = schema.validate(body);

            if (error) {
                context.res = {
                    status: 400,
                    body: CommonMethod.responseGenerator(400, error.message)
                };
                return;
            }
            if (context.done) context.done();
        };
    }
}

module.exports = new StorageMiddleware();
