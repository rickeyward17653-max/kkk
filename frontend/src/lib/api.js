const securePath = window.location.pathname.match(/^\/p-[^/]+\//)?.[0] || '/';
async function request(path, options={}) {
  const res = await fetch(path, { credentials: 'include', headers: { 'Content-Type': 'application/json', 'x-mini-cpanel-secure-path': securePath, ...(options.headers||{}) }, ...options });
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}
export const api = {
  securePath,
  me:()=>request('/api/auth/me'), login:(body)=>request('/api/auth/login',{method:'POST',body:JSON.stringify(body)}), logout:()=>request('/api/auth/logout',{method:'POST'}),
  summary:()=>request('/api/dashboard/summary'), sites:()=>request('/api/sites'), site:(id)=>request(`/api/sites/${id}`), deploy:(body)=>request('/api/sites/deploy',{method:'POST',body:JSON.stringify(body)}),
  action:(id,a)=>request(`/api/sites/${id}/${a}`,{method:'POST'}), deleteSite:(id)=>request(`/api/sites/${id}`,{method:'DELETE'}), siteBackup:(id)=>request(`/api/sites/${id}/backup`,{method:'POST'}), logsSite:(id)=>request(`/api/sites/${id}/logs`),
  backups:()=>request('/api/backups'), backup:()=>request('/api/backups/create',{method:'POST'}), restore:(n)=>request(`/api/backups/${encodeURIComponent(n)}/restore`,{method:'POST'}), delBackup:(n)=>request(`/api/backups/${encodeURIComponent(n)}`,{method:'DELETE'}),
  monitorServer:()=>request('/api/monitor/server'), monitorContainers:()=>request('/api/monitor/containers'), monitorSites:()=>request('/api/monitor/sites'),
  users:()=>request('/api/users'), createUser:(body)=>request('/api/users',{method:'POST',body:JSON.stringify(body)}), updateUser:(id,body)=>request(`/api/users/${id}`,{method:'PATCH',body:JSON.stringify(body)}), deleteUser:(id)=>request(`/api/users/${id}`,{method:'DELETE'}),
  settings:()=>request('/api/settings'), saveSettings:(body)=>request('/api/settings',{method:'PATCH',body:JSON.stringify(body)}), secure:()=>request('/api/security/secure-url'), regen:()=>request('/api/security/regenerate-secure-url',{method:'POST'}), appLogs:(file='app.log')=>request(`/api/logs?file=${file}`)
};
