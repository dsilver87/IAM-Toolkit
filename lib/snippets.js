// Built-in starting points for the rail's Snippets tab. Each is a name plus row specs; the tool turns them into its own rows.
export const SAVIYNT_SNIPPETS = [
  { name: "Active staff", rows: [{ attr: "employeeType", op: "eq", value: "Staff" }, { attr: "statuskey", op: "eq", value: "1" }] },
  { name: "Ending within 30 days", rows: [{ attr: "enddate", op: "dategte", dateMode: "today" }, { attr: "enddate", op: "datelte", dateMode: "daysFrom", dateDays: 30 }] },
  { name: "Ended more than 30 days ago", rows: [{ attr: "enddate", op: "datelt", dateMode: "daysAgo", dateDays: 30 }] },
  { name: "No end date", rows: [{ attr: "enddate", op: "isnull" }] },
  { name: "Library or IT", rows: [{ attr: "departmentname", op: "in", value: "Library,IT" }] },
  { name: "Email has been updated", rows: [{ attr: "email", op: "isupdated" }] },
];
export const ENTRA_USER_SNIPPETS = [
  { name: "Enabled members (no guests)", rows: [{ attr: "accountEnabled", op: "eq", value: "true", valueType: "bool" }, { attr: "userType", op: "eq", value: "Member", valueType: "string" }] },
  { name: "Department is Library or IT", rows: [{ attr: "department", op: "eq", value: "Library", valueType: "string" }, { attr: "department", op: "eq", value: "IT", joiner: "-or", valueType: "string" }] },
  { name: "Mail ends with a domain", rows: [{ attr: "mail", op: "endsWith", value: "@example.edu.au", valueType: "string" }] },
  { name: "Not synced from on-premises", rows: [{ attr: "dirSyncEnabled", op: "ne", value: "true", valueType: "bool" }] },
];
export const ENTRA_DEVICE_SNIPPETS = [
  { name: "Corporate Windows devices", rows: [{ attr: "deviceOwnership", op: "eq", value: "Company", valueType: "string" }, { attr: "deviceOSType", op: "eq", value: "Windows", valueType: "string" }] },
  { name: "iPhone or Android", rows: [{ attr: "deviceOSType", op: "eq", value: "iPhone", valueType: "string" }, { attr: "deviceOSType", op: "eq", value: "Android", joiner: "-or", valueType: "string" }] },
  { name: "Enabled devices", rows: [{ attr: "accountEnabled", op: "eq", value: "true", valueType: "bool" }] },
];
export const GRAPH_SNIPPETS = [
  { name: "Enabled members", rows: [{ attr: "accountEnabled", op: "eq", value: "true", valueType: "bool" }, { attr: "userType", op: "eq", value: "Member" }] },
  { name: "Department is Library", rows: [{ attr: "department", op: "eq", value: "Library" }] },
  { name: "Name starts with", rows: [{ attr: "displayName", op: "startsWith", value: "Dan" }] },
  { name: "Job title contains", rows: [{ attr: "jobTitle", op: "contains", value: "Manager" }] },
];
export const CSV_SNIPPETS = [
  { name: "New starter", text: "username,firstname,lastname,email,employeeType,startdate,enddate,departmentname" },
  { name: "End date update", text: "username,enddate" },
  { name: "Name change", text: "username,firstname,lastname,displayname" },
  { name: "Department move", text: "username,departmentname,title,manager" },
];
export const GRAPH_BATCH_SNIPPETS = [
  { name: "User, manager and groups", rows: [{ url: "/users/{id}" }, { url: "/users/{id}/manager" }, { url: "/users/{id}/memberOf" }] },
  { name: "Last sign-in", rows: [{ url: "/users/{id}?$select=displayName,userPrincipalName,signInActivity" }] },
  { name: "Disable a user", rows: [{ method: "PATCH", url: "/users/{id}", body: '{\n  "accountEnabled": false\n}' }] },
  { name: "Disable, then revoke sessions", rows: [{ method: "PATCH", url: "/users/{id}", body: '{\n  "accountEnabled": false\n}' }, { method: "POST", url: "/users/{id}/revokeSignInSessions", dependsOn: "1" }] },
  { name: "Add a member to a group", rows: [{ method: "POST", url: "/groups/{groupId}/members/$ref", body: '{\n  "@odata.id": "https://graph.microsoft.com/v1.0/directoryObjects/{userId}"\n}' }] },
];
