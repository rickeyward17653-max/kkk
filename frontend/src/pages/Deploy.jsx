import { useState } from 'react';
import { api } from '../lib/api';

export default function Deploy(){
  const [form,setForm]=useState({siteName:'',githubUrl:'',domain:'',migrate:false});
  const [site,setSite]=useState(null),[err,setErr]=useState(''),[loading,setLoading]=useState(false);
  async function submit(e){
    e.preventDefault(); setLoading(true); setErr(''); setSite(null);
    try{const r=await api.deploy(form); setSite(r)}catch(e){setErr(e.message)}finally{setLoading(false)}
  }
  return <div className="space-y-4 max-w-3xl">
    <form onSubmit={submit} className="card p-6 space-y-4">
      <input className="input" placeholder="site-name" value={form.siteName} onChange={e=>setForm({...form,siteName:e.target.value})}/>
      <input className="input" placeholder="https://github.com/user/repo.git" value={form.githubUrl} onChange={e=>setForm({...form,githubUrl:e.target.value})}/>
      <input className="input" placeholder="domain.com hoặc bỏ trống để dùng IP:port" value={form.domain} onChange={e=>setForm({...form,domain:e.target.value})}/>
      <label className="flex gap-2"><input type="checkbox" checked={form.migrate} onChange={e=>setForm({...form,migrate:e.target.checked})}/> Laravel migrate --force</label>
      {err&&<p className="text-red-500 whitespace-pre-wrap">{err}</p>}
      <button className="btn" disabled={loading}>{loading?'Deploying...':'Deploy from GitHub'}</button>
    </form>
    {site&&<div className="card p-5 space-y-2">
      <h2 className="font-bold text-lg">Deploy thành công</h2>
      <p><b>Site:</b> {site.siteName}</p>
      <p><b>Framework:</b> {site.framework}</p>
      <p><b>Container:</b> {site.containerName}</p>
      <p><b>Port:</b> {site.publicPort}</p>
      <p><b>Public URL:</b> {site.publicUrl}</p>
      <p><b>Logs:</b> docker logs --tail 200 {site.containerName}</p>
      <p className="text-sm text-slate-500">Nếu dùng domain trong CyberPanel, tạo website/domain trên CyberPanel rồi reverse proxy hoặc trỏ về port này theo cấu hình của bạn.</p>
    </div>}
  </div>
}
