import { useApi } from '../hooks/useApi';
import { api } from '../lib/api';

export default function Sites(){
  const {data,error,loading,reload}=useApi(api.sites,[]);
  async function act(id,a){await api.action(id,a);reload()}
  async function del(id){if(confirm('Delete site?')){await api.deleteSite(id);reload()}}
  if(loading)return <p>Loading...</p>;
  if(error)return <p className="text-red-500">{error}</p>;
  return <div className="card overflow-hidden"><table className="w-full text-sm"><thead className="bg-slate-100 dark:bg-slate-800"><tr><th className="p-3 text-left">Site</th><th>Domain / URL</th><th>Status</th><th>Owner</th><th>Actions</th></tr></thead><tbody>{data.map(s=><tr key={s.id} className="border-t border-slate-200 dark:border-slate-800"><td className="p-3 font-semibold">{s.siteName}<div className="text-xs text-slate-500">{s.framework} · {s.containerName}</div></td><td>{s.domain||'-'}<div className="text-xs text-slate-500">port {s.publicPort||s.localPort}</div></td><td>{s.status}</td><td>{s.ownerUserId}</td><td className="space-x-1"><button className="btn-soft" onClick={()=>act(s.id,'start')}>Start</button><button className="btn-soft" onClick={()=>act(s.id,'stop')}>Stop</button><button className="btn-soft" onClick={()=>act(s.id,'restart')}>Restart</button><button className="btn-soft" onClick={()=>api.siteBackup(s.id)}>Backup</button><button className="btn-soft" onClick={()=>del(s.id)}>Delete</button></td></tr>)}</tbody></table></div>
}
