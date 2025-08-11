const WidgetScriptConfigurationService = require('../services/widget-script-service');
const CommonMethod = require('../utills/common-method');

module.exports = async (request, context, next) => {
  try {
    context.log('Running widget auth middleware', request.headers);
    let iswidgetscript;
    if (request.iswidgetscript) {
      iswidgetscript = request.iswidgetscript;
    } else if (request.headers) {
      if (typeof request.headers.get === 'function') {
        iswidgetscript = request.headers.get('iswidgetscript');
      } else {
        iswidgetscript = request.headers['iswidgetscript'];
      }
    }
    context.log('iswidgetscript', iswidgetscript);
    if (iswidgetscript !== 'true') {
      return {
        status: 401,
        body: JSON.stringify(CommonMethod.responseGenerator(401, 'Unauthorized'))
      };
    }
    context.log('Widget auth middleware executed');
    return next(request, context);
  } catch (error) {
    context.log('Authentication error:', error);
    return {
      status: 401,
      body: JSON.stringify(CommonMethod.responseGenerator(401, 'Token invalid'))
    };
  }
};
