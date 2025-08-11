const StorageService = require('../services/storage-service');
const CommonMethod = require('../utills/common-method');
const { Worker } = require('worker_threads');
const { v4: uuidv4 } = require('uuid');
const backgroundTaskSiteMapDataUpload = require('../utills/backgroundTaskSiteMapdataUpload');

module.exports = {
    // File upload
    async uploadFile(body, files, botId, context) {
        let logBuffer = "";
        let FILE_NAMES = CommonMethod.getFileNameForLog();
        const logFileName = FILE_NAMES['STORAGE_FILE'];
        const uniqueId = Date.now();
        await CommonMethod.writeNewLog(` - ${uniqueId} -   Starting uploadFile`, logFileName);
        try {


            context.log("botIDDDDDDDDDDDDDDDDDDDDDDDDDDDDD", botId)

            let names = body.names;
            let sources = body.sources;
            context.log("names and sources", names, sources)
            await CommonMethod.writeNewLog(` - ${uniqueId} -   botId: ${botId}, names: ${JSON.stringify(names)}, sources: ${JSON.stringify(sources)}`, logFileName);
            const originalNames = (files || []).map(file => file.originalname);
            const buffers = (files || []).map(file => file.buffer);
            await CommonMethod.writeNewLog(` - ${uniqueId} -  originalNames: ${JSON.stringify(originalNames)}`, logFileName);
            const fileUrls = await StorageService.uploadFiles(originalNames, buffers, botId, names, logFileName, uniqueId, context);
            logBuffer += `\n File URLs received: ${JSON.stringify(fileUrls)}`;
            let job_id = null;
            if (process.env?.INFRA_PROVIDER?.toLowerCase() === 'aws' && fileUrls?.length && fileUrls?.length == 1) {
                try {
                    job_id = await StorageService.startIngestionJob(uniqueId);
                } catch (error) {
                    job_id = null;
                }
                logBuffer += `\n Ingestion job started with ID: ${job_id}`;
            }
            if (process.env?.INFRA_PROVIDER?.toLowerCase() === 'azure' && fileUrls?.length && fileUrls?.length == 1) {
                try {
                    await StorageService.startIngestionJob(uniqueId);
                    job_id = uuidv4().split('-')[0];
                } catch (error) {
                    job_id = null;
                }
                logBuffer += `\n Ingestion job started with ID: ${job_id}`;
            }
            let filesObj = [];
            for (const [index, name] of (names || []).entries()) {

                context.log("fileUrls.lengthe 1", fileUrls?.length)

                filesObj.push({
                    sourceType: "file",
                    knowledgeBaseName: name,
                    knowledgeBaseStatus: fileUrls?.length == 1 ? 1 : 0,
                    url: fileUrls[index],
                    extention: fileUrls[index]?.split('.')?.pop(),
                    characterCount: buffers?.[index]?.toString('utf8')?.length,
                    createdBy: new Date().toISOString(),
                    updatedBy: new Date().toISOString(),
                    botId: botId,
                    enableSource: sources?.[index] == true ? true : false,
                    ingestionJobId: job_id,
                });
            }
            const createdDocuments = await StorageService.createManyKnowledge(filesObj, logFileName, uniqueId);
            logBuffer += `\n Number of documents created: ${createdDocuments.length}`;
            if (createdDocuments?.length) {
                if (process.env.INFRA_PROVIDER?.toLowerCase() === 'aws' && createdDocuments?.length && createdDocuments?.length > 1) {
                    try {
                        job_id = await StorageService.startIngestionJob(uniqueId);
                        if (job_id) {
                            let id = Math.random()?.toString(36)?.substring(2, 8);
                            await StorageService.createIngestionJob({
                                PK: `BOT#${botId}`,
                                ingestionJobId: job_id,
                                createAt: new Date().toISOString(),
                                noOfDocuments: createdDocuments.length,
                                status: 0,
                                SK: `INGESTIONID#${job_id}#${id}`,
                            }, job_id, uniqueId, context);
                            await StorageService.bulkUpdateIngestionJobIdKnowledgeBaseStatus(createdDocuments, { ingestionJobId: job_id }, logFileName, uniqueId);
                        }
                    } catch (error) {
                        job_id = null;
                    }
                    logBuffer += "\n processUploadedFilesForTraining triggered for AWS single file.";
                } else if (process.env?.INFRA_PROVIDER?.toLowerCase() === 'azure') {
                    try {
                        await StorageService.startIngestionJob(uniqueId);
                        job_id = uuidv4().split('-')[0];
                        if (job_id) {
                            const indexerData = {
                                status: 0,
                                ingestionJobId: job_id,
                                ingestionTime: new Date().toISOString(),
                                noOfDocuments: createdDocuments.length,
                                botId: botId,
                            };

                            context.log("indexerData", indexerData)
                            await StorageService.createIngestionJob(indexerData, logFileName, uniqueId, context);
                            await StorageService.bulkUpdateIngestionJobIdKnowledgeBaseStatus(createdDocuments, { ingestionJobId: job_id }, logFileName, uniqueId);
                        }
                    } catch (error) {
                        job_id = null;
                    }
                }
                logBuffer += "\n processUploadedFilesForTraining triggered.";
            }
            logBuffer += "\n uploadFile completed successfully.";
            await CommonMethod.writeNewLog(logBuffer, logFileName);
            return {
                status: 200,
                body: JSON.stringify(CommonMethod.responseGenerator(200, 'The files have been uploaded successfully.'))
            };
        } catch (error) {
            logBuffer += `\n ❌ Error in uploadFile: ${error.message}`;
            await CommonMethod.writeNewLog(logBuffer, logFileName);
            // return {
            //     status: 500,
            //     body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
            // };
            throw error;
        }
    },

    // Get KnowledgeBase List
    async getKnowledgeBaseList(request, context) {
        const logFileName = CommonMethod.getFileNameForLog()['STORAGE_FILE'];
        const uniqueId = Date.now();
        await CommonMethod.writeNewLog(` - ${uniqueId} -  Starting getKnowledgeBaseList`, logFileName);
        try {
            let botId = request.params.botId;
            if (!botId && request.params.restOfPath) {
                const match = request.params.restOfPath.match(/list\/([a-f0-9\-]+)/i);
                if (match && match[1]) {
                    botId = match[1];
                }
            }
            await CommonMethod.writeNewLog(` - ${uniqueId} - botId: ${botId}`, logFileName);
            const knowledgeBase = await StorageService.getKnowledgeBaseList(botId, request.query, logFileName, uniqueId, context);
            await CommonMethod.writeNewLog(` - ${uniqueId} - Received knowledge base with page: ${knowledgeBase?.page || 1}, size: ${knowledgeBase.size}, totalCount: ${knowledgeBase?.totalCount || 0} \n lastEvaluatedKey: ${JSON.stringify(knowledgeBase?.lastEvaluatedKey || null)}`, logFileName);
            return {
                status: 200,
                body: JSON.stringify(CommonMethod.responseGenerator(200, 'Knowledge base get successfully.', knowledgeBase.data || [], knowledgeBase?.page || 1, knowledgeBase.size, knowledgeBase?.totalCount || 0, knowledgeBase?.lastEvaluatedKey || null))
            };
        } catch (error) {
            await CommonMethod.writeNewLog(` - ${uniqueId} - ❌ Error in getKnowledgeBaseList: ${error.message}`, logFileName);
            // return {
            //     status: 500,
            //     body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
            // };
            throw error;
        }
    },

    // Website data scrape and upload file into respective storage
    async websiteDataUploadFile(requestBody, context) {
        const logFileName = CommonMethod.getFileNameForLog()['STORAGE_FILE'];
        const uniqueId = Date.now();
        await CommonMethod.writeNewLog(` - ${uniqueId} -   Starting websiteDataUploadFile`, logFileName);

        context.log(`Request Body: ${requestBody}`);

        try {
            let botId = requestBody.botId;
            let url = requestBody.url;
            let frequency = requestBody.frequency;
            let type = requestBody.type;
            let enableSource = requestBody.enableSource;
            let datares = requestBody.datares;
            await CommonMethod.writeNewLog(` - ${uniqueId} -  botId: ${botId}, url: ${url}, frequency: ${frequency}, type: ${type}, enableSource: ${enableSource}`, logFileName);
            if (CommonMethod.isCompressedFile(url) && process.env?.INFRA_PROVIDER?.toLowerCase() === 'aws') {
                let isFileExist = await StorageService._fileExistsInDBKnowledgebaseName(url, [], { botId: botId, sourceType: 'ZIP' }, uniqueId, context);
                if (isFileExist?.length > 0) {
                    await CommonMethod.writeNewLog(` - ${uniqueId} - The provided URL already exists in the system ${url}`, logFileName);
                    return {
                        status: 400,
                        body: JSON.stringify(CommonMethod.responseGenerator(400, 'The provided URL already exists in the system'))
                    };
                }
                const worker = new Worker('./utills/backgroudTaskWebsiteZipData.js');
                let dbObj = {
                    sourceType: type,
                    enableSource,
                    knowledgeBaseName: '',
                    knowledgeBaseStatus: 1,
                    url: '',
                    frequency,
                    characterCount: '',
                    createdBy: new Date().toISOString(),
                    updatedBy: new Date().toISOString(),
                    botId: botId,
                    extention: '',
                };
                if (datares?.date) dbObj.date = datares.date;
                if (datares?.day) dbObj.day = datares.day;
                if (datares?.time) dbObj.time = datares.time;
                let hour = datares?.time?.split(':')?.[0];
                if (frequency === 'hourly') dbObj.nextRefreshDate = CommonMethod.getNextHourlyDateUTCForEveryHour();
                else if (frequency === 'daily') dbObj.nextRefreshDate = CommonMethod.getNextSameUtcHourDateUTCForEveryDay();
                else if (frequency === 'weekly') dbObj.nextRefreshDate = CommonMethod.getNextDayAtHourUTCForEveryWeek(datares.day, hour);
                else if (frequency === 'monthly') dbObj.nextRefreshDate = CommonMethod.getNextMonthAtDateAndHourUTCForEveryMonth(datares.date, hour);
                await CommonMethod.writeNewLog(` - ${uniqueId} -  Prepared dbObj for zip processing`, logFileName);
                const createdDocuments = await StorageService.createManyKnowledge([{ ...dbObj, isParentZipUrl: true, knowledgeBaseName: url, sourceType: 'zip', cronStatus: 'completed' }], logFileName, uniqueId, context);
                await CommonMethod.writeNewLog(` - ${uniqueId} -  Created documents for zip: ${createdDocuments.length}`, logFileName);
                if (createdDocuments.length) {
                    worker.postMessage({ allData: datares, dbObj: { ...dbObj, zipUrlParentId: createdDocuments[0]?.id }, uniqueId });
                    await CommonMethod.writeNewLog(` - ${uniqueId} - Worker triggered with zip data.`, logFileName);
                }
            } else if (!CommonMethod.isCompressedFile(url)) {
                let isFileExist = await StorageService._fileExistsInDBKnowledgebaseName(url, [], { botId: botId, sourceType: 'WEBSITE' }, uniqueId, context);
                if (isFileExist?.length > 0) {
                    await CommonMethod.writeNewLog(` - ${uniqueId} - The provided URL already exists in the system ${url}`, logFileName);
                    return {
                        status: 400,
                        body: JSON.stringify(CommonMethod.responseGenerator(400, 'The provided URL already exists in the system'))
                    };
                }
                const content = await StorageService.websiteDataScrape(botId, url, logFileName, uniqueId, context);
                await CommonMethod.writeNewLog(` - ${uniqueId} - craped website content length: ${content?.length || 0}`, logFileName);
                if (content) {
                    const fileUrl = await StorageService.uploadTextFile(content, botId, url, false, logFileName, uniqueId, context);
                    await CommonMethod.writeNewLog(` - ${uniqueId} - Uploaded text file received URL: ${fileUrl}`, logFileName);
                    if (fileUrl) {
                        let obj = {
                            sourceType: type,
                            enableSource,
                            knowledgeBaseName: url,
                            knowledgeBaseStatus: 1,
                            url: fileUrl,
                            frequency,
                            characterCount: content?.length,
                            createdBy: new Date().toISOString(),
                            updatedBy: new Date().toISOString(),
                            botId: botId,
                            extention: 'txt',
                        };
                        if (datares?.date) obj.date = datares.date;
                        if (datares?.day) obj.day = datares.day;
                        if (datares?.time) obj.time = datares.time;
                        let hour = datares?.time?.split(':')?.[0];
                        if (frequency === 'hourly') obj.nextRefreshDate = CommonMethod.getNextHourlyDateUTCForEveryHour();
                        else if (frequency === 'daily') obj.nextRefreshDate = CommonMethod.getNextSameUtcHourDateUTCForEveryDay();
                        else if (frequency === 'weekly') obj.nextRefreshDate = CommonMethod.getNextDayAtHourUTCForEveryWeek(datares.day, hour);
                        else if (frequency === 'monthly') obj.nextRefreshDate = CommonMethod.getNextMonthAtDateAndHourUTCForEveryMonth(datares.date, hour);
                        let dataArray = [{ ...obj }];
                        const createdDocuments = await StorageService.createManyKnowledge(dataArray, logFileName, uniqueId, context);
                        await CommonMethod.writeNewLog(` - ${uniqueId} -Created documents for website data: ${createdDocuments.length}`, logFileName);
                        if (createdDocuments.length) {
                            try {
                                await StorageService.startIngestionJob(uniqueId, context);
                            } catch (error) {}
                            await CommonMethod.writeNewLog(`${uniqueId} - startIngestionJob for triggered for website data`, logFileName);
                        }
                    }
                }
            } else {
                await CommonMethod.writeNewLog(` - ${uniqueId} - The provided URL is not a valid compressed file or website link. ${url}`, logFileName);
                return {
                    status: 400,
                    body: JSON.stringify(CommonMethod.responseGenerator(400, 'The provided URL is not a valid compressed file or website link.'))
                };
            }
            await CommonMethod.writeNewLog(` - ${uniqueId} -  websiteDataUploadFile completed successfully.`, logFileName);
            return {
                status: 200,
                body: JSON.stringify(CommonMethod.responseGenerator(200, 'Website data has been saved successfully.'))
            };
        } catch (error) {
            await CommonMethod.writeNewLog(` - ${uniqueId} -  Error in websiteDataUploadFile: ${error.message}`, logFileName);
            // return {
            //     status: 500,
            //     body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
            // };
            throw error;
        }
    },

    // Get all links from xml url, scrape data and upload file into respective storage
    async siteMapDataUploadFile(body, context) {
        const uniqueId = Date.now();
        const logFileName = CommonMethod.getFileNameForLog()['STORAGE_FILE'];
        await CommonMethod.writeNewLog(`${uniqueId} - Starting siteMapDataUploadFile`, logFileName);

        context.log(`Request Body: ${JSON.stringify(body)}`);
        try {
            let botId = body.botId;
            let url = body.url;
            let frequency = body.frequency;
            let type = body.type;
            let enableSource = body.enableSource;
            let isFileExist = await StorageService._fileExistsInDBKnowledgebaseName(url, [], { botId: botId, sourceType: 'XML' }, uniqueId, context);
            if (isFileExist?.length > 0) {
                await CommonMethod.writeNewLog(` - ${uniqueId} - The provided URL already exists in the system ${url}`, logFileName);
                return {
                    status: 400,
                    body: JSON.stringify(CommonMethod.responseGenerator(400, 'The provided URL already exists in the system'))
                };
            }
            let links = await CommonMethod.getLinksFromXml(url, logFileName, context);
            await CommonMethod.writeNewLog(`${uniqueId} - Retrieved ${links?.length || 0} links from XML.`, logFileName);
            // const worker = new Worker('./utills/backgroundTaskSiteMapDataUpload.js');
            // worker.postMessage({
            //     links,
            //     botId,
            //     frequency,
            //     xmlUrl: url,
            //     enableSource,
            //     date: request.body?.date || '',
            //     time: request.body?.time || '',
            //     day: request.body?.day || '',
            //     uniqueId
            // });

             // Call the updated async processor (uses Azure Service Bus internally)

             context.log("links", links);
            backgroundTaskSiteMapDataUpload({
                links,
                botId,
                frequency,
                xmlUrl: url,
                enableSource,
                date: body?.date || '',
                time: body?.time || '',
                day: body?.day || '',
                uniqueId
             }, context);

            await CommonMethod.writeNewLog(`${uniqueId} - Worker triggered for sitemap processing.`, logFileName);
            return {
                status: 200,
                body: JSON.stringify(CommonMethod.responseGenerator(200, 'The sitemap data is being saved.'))
            };
        } catch (error) {
            await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in siteMapDataUploadFile: ${error.message}`, logFileName);
            // return {
            //     status: 500,
            //     body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
            // };
            throw error;
        }
    },

    async scrapUrlData(request, context) {
        const logFileName = CommonMethod.getFileNameForLog()['STORAGE_FILE'];
        let logBuffer = "\n Starting scrapUrlData";
        try {
            let url = request.body.url;
            logBuffer += `\n Scraping URL: ${url}`;
            const content = await StorageService.websiteDataScrape('botId', url, logFileName, context);
            logBuffer += `\n Scraped content length: ${content?.length || 0}`;
            await CommonMethod.writeNewLog(logBuffer, logFileName);
            return {
                status: 200,
                body: JSON.stringify(CommonMethod.responseGenerator(200, 'Data scrapped.', content))
            };
        } catch (error) {
            logBuffer += `\n ❌ Error in scrapUrlData: ${error.message}`;
            await CommonMethod.writeNewLog(logBuffer, logFileName);
            // return {
            //     status: 500,
            //     body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
            // };
            throw error;
        }
    },

    async deleteKnowledgebaseData(request, context) {
        const uniqueId = Date.now();
        const logFileName = CommonMethod.getFileNameForLog()['STORAGE_FILE'];
        let id, url, partitionKey, PK, SK;

        context.log(`Request Query: ${JSON.stringify(request.query)}`);
        try {
            await CommonMethod.writeNewLog(`${uniqueId} - Starting deleteKnowledgebaseData`, logFileName);
            id = request.query.get('id');
            url = request.query.get('url');
            partitionKey = request.query?.get('partitionKey');
            PK = request.query?.get('PK');
            SK = request.query?.get('SK');
            await CommonMethod.writeNewLog(`${uniqueId} - Removing document for id: ${id} using partitionKey: ${JSON.stringify(partitionKey ? partitionKey : { PK, SK })}`, logFileName);
            await StorageService.deleteKnowledgeBaseData(id, url, partitionKey ? partitionKey : { PK, SK }, request.query, logFileName, uniqueId, context);
            await CommonMethod.writeNewLog(`${uniqueId} - Document deleted successfully.`, logFileName);
            return {
                status: 200,
                body: JSON.stringify(CommonMethod.responseGenerator(200, 'Knowledge base deleted successfully.'))
            };
        } catch (error) {
            await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in deleteKnowledgebaseData: ${error.message}`, logFileName);
            // return {
            //     status: 500,
            //     body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
            // };
            throw error;
        }
    },

    async createQuestionAndAnswerKnowledgeBase(botId, body, context) {
        const uniqueId = Date.now();
        const logFileName = CommonMethod.getFileNameForLog()['STORAGE_FILE'];
        let question, answer, type, content, fileUrl, data, createdDocuments;

        try {
            await CommonMethod.writeNewLog(`${uniqueId} - Starting createQuestionAndAnswerKnowledgeBase`, logFileName);
            question = body.question;
            answer = body.answer;
            type = body.type;
            await CommonMethod.writeNewLog(`${uniqueId} - botId: ${botId}, question: ${question}`, logFileName);
            content = `${question}\n${answer}`;
            if (content) {
                fileUrl = await StorageService.uploadTextFile(content, botId, null, false, logFileName, uniqueId, context);
                await CommonMethod.writeNewLog(`${uniqueId} - Text file uploaded with URL: ${fileUrl}`, logFileName);
                if (fileUrl) {
                    data = [{
                        sourceType: type,
                        knowledgeBaseName: question,
                        question: question,
                        answer: answer,
                        knowledgeBaseStatus: 1,
                        url: fileUrl,
                        characterCount: content?.length,
                        createdBy: new Date().toISOString(),
                        updatedBy: new Date().toISOString(),
                        botId: botId,
                        extention: 'txt',
                    }];
                    createdDocuments = await StorageService.createManyKnowledge(data, logFileName, uniqueId, context);
                    await CommonMethod.writeNewLog(`${uniqueId} - Created ${createdDocuments.length} Q&A document(s).`, logFileName);
                    if (createdDocuments.length) {
                        try {
                            await StorageService.startIngestionJob(uniqueId);
                        } catch (error) {}
                        await CommonMethod.writeNewLog(`${uniqueId} - processUploadedFilesForTraining triggered for Q&A.`, logFileName);
                    }
                }
            }
            return {
                status: 200,
                body: JSON.stringify(CommonMethod.responseGenerator(200, 'Q & A data saved.'))
            };
        } catch (error) {
            await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in createQuestionAndAnswerKnowledgeBase: ${error.message}`, logFileName);
            // return {
            //     status: 500,
            //     body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
            // };
            throw error;
        }
    },

    async websiteRefreshData(body, context) {
        const uniqueId = Date.now();
        const logFileName = CommonMethod.getFileNameForLog()['STORAGE_FILE'];
        let id, url, partitionKey, botId, content, fileUrl, updatedData;
        try {
            await CommonMethod.writeNewLog(`${uniqueId} - Starting websiteRefreshData`, logFileName);
            id = body.id;
            url = body.url;
            partitionKey = body.partitionKey;
            botId = partitionKey.PK ? partitionKey.PK.replace('BOT#', '') : partitionKey;
            await CommonMethod.writeNewLog(`${uniqueId} - Refreshing website knowledge base for id: ${id}, url: ${url}`, logFileName);
            if (body.isZipUrl == true && process.env?.INFRA_PROVIDER?.toLowerCase() === 'aws') {
                try {
                    await StorageService.startIngestionJob(uniqueId, context);
                } catch (error) {}
            } else {
                content = await StorageService.websiteDataScrape(partitionKey, url, logFileName, uniqueId, context);
                await CommonMethod.writeNewLog(`${uniqueId} - Scraped content length: ${content?.length || 0}`, logFileName);
                if (content) {
                    fileUrl = await StorageService.uploadTextFile(content, botId, url, false, logFileName, uniqueId, context);
                    await CommonMethod.writeNewLog(`${uniqueId} - Uploaded refresh file URL: ${fileUrl}`, logFileName);
                    if (fileUrl) {
                        updatedData = {
                            url: fileUrl,
                            characterCount: content?.length,
                            updatedBy: new Date(),
                        };
                        await StorageService.updateKnowledgeBaseData(id, updatedData, partitionKey, logFileName, uniqueId, context);
                        await CommonMethod.writeNewLog(`${uniqueId} - Knowledge base updated via wesiteRefreshData.`, logFileName);
                    }
                }
            }
            return {
                status: 200,
                body: JSON.stringify(CommonMethod.responseGenerator(200, 'The website knowledge base has been updated.'))
            };
        } catch (error) {
            await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in wesiteRefreshData: ${error.message}`, logFileName);
            // return {
            //     status: 500,
            //     body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
            // };
            throw error;
        }
    },

    async siteMapRefreshData(body, context) {
        const uniqueId = Date.now();
        const logFileName = CommonMethod.getFileNameForLog()['STORAGE_FILE'];
        let id, url, partitionKey, botId, content, fileUrl, updatedData;
        try {
            await CommonMethod.writeNewLog(`${uniqueId} - Starting siteMapRefreshData`, logFileName);
            id = body.id;
            url = body.url;
            partitionKey = body.partitionKey;
            botId = partitionKey.PK ? partitionKey.PK.replace('BOT#', '') : partitionKey;
            await CommonMethod.writeNewLog(`${uniqueId} - Refreshing sitemap knowledge base for id: ${id}, url: ${url}`, logFileName);
            content = await StorageService.websiteDataScrape(partitionKey, url, logFileName, uniqueId, context);
            await CommonMethod.writeNewLog(`${uniqueId} - Scraped content length: ${content?.length || 0}`, logFileName);
            if (content) {
                fileUrl = await StorageService.uploadTextFile(content, botId, url, false, logFileName, uniqueId, context);
                await CommonMethod.writeNewLog(`${uniqueId} - Uploaded refresh file URL: ${fileUrl}`, logFileName);
                if (fileUrl) {
                    updatedData = {
                        url: fileUrl,
                        characterCount: content?.length,
                        updatedBy: new Date(),
                    };
                    await StorageService.updateKnowledgeBaseData(id, updatedData, partitionKey, logFileName , uniqueId, context);
                    await CommonMethod.writeNewLog(`${uniqueId} - Knowledge base updated via siteMapRefreshData.`, logFileName);
                }
            }
            return {
                status: 200,
                body: JSON.stringify(CommonMethod.responseGenerator(200, 'The sitemap knowledge base has been updated.'))
            };
        } catch (error) {
            await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in siteMapRefreshData: ${error.message}`, logFileName);
            // return {
            //     status: 500,
            //     body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
            // };
            throw error;
        }
    },

    async changeExposeSource(body, context) {
        const uniqueId = Date.now();
        const logFileName = CommonMethod.getFileNameForLog()['STORAGE_FILE'];
        let id, partitionKey, enableSource;
        try {
            await CommonMethod.writeNewLog(`${uniqueId} - Starting changeExposeSource`, logFileName);
            id = body.id;
            partitionKey = body.partitionKey;
            enableSource = body.enableSource;
            await CommonMethod.writeNewLog(`${uniqueId} - Changing expose source for id: ${id} to ${enableSource}`, logFileName);
            await StorageService.changeExposeSource(id, { enableSource }, partitionKey, logFileName, uniqueId, );
            await CommonMethod.writeNewLog(`${uniqueId} - changeExposeSource completed successfully.`, logFileName);
            return {
                status: 200,
                body: JSON.stringify(CommonMethod.responseGenerator(200, 'The expose source has been updated.'))
            };
        } catch (error) {
            await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in changeExposeSource: ${error.message}`, logFileName);
            // return {
            //     status: 500,
            //     body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
            // };
            throw error;
        }
    }
};
