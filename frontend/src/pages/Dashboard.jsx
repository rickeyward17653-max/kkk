import { useApi } from '../hooks/useApi';
import { api } from '../lib/api';
import { Card } from '../components/Card';

export default function Dashboard(){
  const {data,error,loading}=useApi(api.summary,[]);
  if(loading)return <p>Loading...</p>;
  if(error)return <p className="text-red-500">{error}</p>;
  return <div className="space-y-4">
    <div className="grid md:grid-cols-3 gap-4"><Card title="Total sites" value={data.totalSites}/><Card title="Running" value={data.running}/><Card title="Stopped" value={data.stopped}/></div>
    <div className="card p-5">
      <h2 className="font-bold mb-2">CyberPanel</h2>
      {data.cyberPanelUrl ? <p>CyberPanel full installed: <a className="text-blue-600 underline" href={data.cyberPanelUrl} target="_blank" rel="noreferrer">{data.cyberPanelUrl}</a></p> : <p>CyberPanel URL not configured yet.</p>}
    </div>
  </div>
}
