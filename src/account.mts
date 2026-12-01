/** BUILD_MARKER: JSA_LOCAL_G3C8_V1_5_9_20261106 | Jira account metadata only; NEVER serialize API tokens */
export type AuthMode = 'classic'|'scoped';
export interface JiraAccount {
  id:string; name:string; siteUrl:string; email:string; authMode:AuthMode;
  cloudId:string; credentialRef:string; createdAt:string; updatedAt:string;
}
export type PublicJiraAccount = Omit<JiraAccount,'credentialRef'> & {hasToken:boolean};
export interface AccountInput {
  name:string; siteUrl:string; email:string; authMode:AuthMode; cloudId:string; token:string;
}
export function normalizeJiraSite(value:unknown):string {
  const input=String(value??'').trim().replace(/\/+$/,'');
  let u:URL; try {u=new URL(input);} catch {throw new Error('Jira 사이트 주소 형식이 올바르지 않습니다.');}
  if(u.protocol!=='https:' || !/^[a-z\d-]+\.atlassian\.net$/i.test(u.hostname) || u.username||u.password||u.port||u.search||u.hash||u.pathname!=='/')
    throw new Error('Jira 사이트는 https://{사이트}.atlassian.net 주소만 허용합니다.');
  return u.origin.toLowerCase();
}
export function validateAccountInput(raw:unknown,allowMissingToken=false):AccountInput {
  if(!raw || typeof raw!=='object' || Array.isArray(raw))throw new Error('계정 입력 형식이 올바르지 않습니다.');
  const p=raw as Record<string,unknown>;
  const text=(key:string,max:number)=>{const value=String(p[key]??'').trim();if(value.length>max)throw new Error(`${key} 길이 제한을 초과했습니다.`);return value;};
  const name=text('name',80);if(!name)throw new Error('연결 이름을 입력하세요.');
  const siteUrl=normalizeJiraSite(text('siteUrl',250));
  const email=text('email',254).toLowerCase();
  if(!/^[^\s@:]+@[^\s@:]+\.[^\s@:]+$/.test(email))throw new Error('Jira 계정 이메일을 확인하세요.');
  const authMode=p.authMode==='scoped'?'scoped':p.authMode==='classic'?'classic':null;
  if(!authMode)throw new Error('API 토큰 종류를 선택하세요.');
  const cloudId=text('cloudId',64);
  if(authMode==='scoped' && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cloudId))
    throw new Error('범위 지정 토큰은 Jira Cloud ID(UUID)를 입력해야 합니다.');
  const token=String(p.token??'').trim();
  if((!token&&!allowMissingToken)||token.length>4000||/[\r\n]/.test(token))throw new Error('API 토큰을 입력하세요(최대 4000자, 줄바꿈 제외).');
  return {name,siteUrl,email,authMode,cloudId:authMode==='scoped'?cloudId.toLowerCase():'',token};
}
export function jiraApiRoot(account:Pick<JiraAccount,'siteUrl'|'authMode'|'cloudId'>):string {
  return account.authMode==='scoped' ? `https://api.atlassian.com/ex/jira/${account.cloudId}` : normalizeJiraSite(account.siteUrl);
}
