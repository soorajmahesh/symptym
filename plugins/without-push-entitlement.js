// Free (personal) Apple teams can't sign apps with the Push Notifications capability, which
// expo-notifications adds by default. Symptym only schedules local reminders, so for personal-team
// device builds we drop the entitlement. Enable with FREE_APPLE_TEAM=1 when running prebuild.
// List this plugin first in app.json: entitlement mods run in reverse order, so it then runs last.
const { withEntitlementsPlist } = require('expo/config-plugins');

module.exports = function withoutPushEntitlement(config) {
  if (!process.env.FREE_APPLE_TEAM) return config;
  return withEntitlementsPlist(config, cfg => {
    delete cfg.modResults['aps-environment'];
    return cfg;
  });
};
