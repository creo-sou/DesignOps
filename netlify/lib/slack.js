// Only an administrator's production environment can enable an approved Slack app.
// Never return any of these values to the browser or let requests configure them.
export function slackEnv(e) {
 const enabled=e.SLACK_DM_ENABLED==='true'&&/^xoxb-[A-Za-z0-9-]+$/.test(e.SLACK_BOT_TOKEN||'')&&/^T[A-Z0-9]+$/.test(e.SLACK_TEAM_ID||'');
 if(!enabled)return {};
 const channel=/^[CG][A-Z0-9]+$/.test(e.SLACK_NOTIFY_CHANNEL_ID||'')?e.SLACK_NOTIFY_CHANNEL_ID:undefined;
 const interactive=e.SLACK_INTERACTIVITY_ENABLED==='true'&&/^[a-f0-9]{32}$/i.test(e.SLACK_SIGNING_SECRET||'');
 return {SLACK_DM_ENABLED:'true',SLACK_BOT_TOKEN:e.SLACK_BOT_TOKEN,SLACK_TEAM_ID:e.SLACK_TEAM_ID,SLACK_NOTIFY_CHANNEL_ID:channel,SLACK_INTERACTIVITY_ENABLED:interactive?'true':'false',SLACK_SIGNING_SECRET:interactive?e.SLACK_SIGNING_SECRET:undefined};
}
