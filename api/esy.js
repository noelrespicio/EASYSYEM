// Vercel serverless endpoint for Esy. Uses the employee's own Supabase session
// and public/publishable key; never uses the Supabase service-role key.
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://oaorsmayfosxrfahkxgi.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'sb_publishable_Vx0EZwKgcNMQNLpmb6RtKw_wpwZ15Bz';

const MONTHS = {january:1,jan:1,february:2,feb:2,march:3,mar:3,april:4,apr:4,may:5,june:6,jun:6,july:7,jul:7,august:8,aug:8,september:9,sep:9,sept:9,october:10,oct:10,november:11,nov:11,december:12,dec:12};
const FIELDS = {
  time_in: ['time_in','time in','clock in','check in','nag-time in','nag time in','pumasok','pasok'],
  time_out: ['time_out','time out','clock out','check out','nag-time out','nag time out','umuwi','uwi'],
  lunch_break_out: ['lunch_break_out','lb out','lunch out','break out sa lunch'],
  lunch_break_in: ['lunch_break_in','lb in','lunch in','balik galing lunch'],
  coffee_break_out: ['coffee_break_out','cb out','coffee out'],
  coffee_break_in: ['coffee_break_in','cb in','coffee in']
};
const LABELS = {time_in:'Time In',time_out:'Time Out',lunch_break_out:'Lunch Break Out',lunch_break_in:'Lunch Break In',coffee_break_out:'Coffee Break Out',coffee_break_in:'Coffee Break In'};

function localDateString(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function parseDate(q){
  const s=q.toLowerCase(); const now=new Date(new Date().toLocaleString('en-US',{timeZone:'Asia/Manila'}));
  if(/\btoday\b|\bngayon\b/.test(s)) return localDateString(now);
  if(/\byesterday\b|\bkahapon\b/.test(s)){const d=new Date(now);d.setDate(d.getDate()-1);return localDateString(d);}
  let m=s.match(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if(m)return `${m[1]}-${String(+m[2]).padStart(2,'0')}-${String(+m[3]).padStart(2,'0')}`;
  m=s.match(/\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/);
  if(m){let year=m[3]?+m[3]:now.getFullYear();const month=MONTHS[m[1]],day=+m[2];if(!m[3] && month>now.getMonth()+1)year--;return `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;}
  m=s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)(?:\s+(\d{4}))?\b/);
  if(m){let year=m[3]?+m[3]:now.getFullYear();const month=MONTHS[m[2]],day=+m[1];if(!m[3] && month>now.getMonth()+1)year--;return `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;}
  return null;
}
function findField(q){
  const s=q.toLowerCase();
  const ordered=Object.entries(FIELDS).sort((a,b)=>b[1].reduce((n,x)=>n+(/\s/.test(x)?x.length:0),0)-a[1].reduce((n,x)=>n+(/\s/.test(x)?x.length:0),0));
  for(const [field,terms] of ordered) if(terms.some(t=>s.includes(t))) return field;
  if(/attendance|record|dtr|complete|kumpleto/.test(s)) return 'all';
  return null;
}
function formatTime(value){
  if(!value)return null;
  const s=String(value);const time=s.includes('T')?s.split('T')[1].slice(0,8):s.slice(0,8);
  const [hh,mm,ss]=time.split(':').map(Number);if([hh,mm].some(Number.isNaN))return s;
  const d=new Date();d.setHours(hh,mm,ss||0,0);
  return d.toLocaleTimeString('en-PH',{hour:'numeric',minute:'2-digit',second:'2-digit',hour12:true});
}
async function getEmployee(token){
  const r=await fetch(`${SUPABASE_URL}/auth/v1/user`,{headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`}});
  if(!r.ok)throw new Error('Hindi ma-verify ang login session. Mag-login ulit.');
  return r.json();
}
async function getAttendance(token,userId,date){
  const params=new URLSearchParams({select:'attendance_date,time_in,lunch_break_out,lunch_break_in,coffee_break_out,coffee_break_in,time_out',user_id:`eq.${userId}`,attendance_date:`eq.${date}`,limit:'1'});
  const r=await fetch(`${SUPABASE_URL}/rest/v1/attendance?${params}`,{headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`}});
  const body=await r.json();if(!r.ok)throw new Error(body.message||'Hindi mabasa ang attendance. Suriin ang Supabase RLS policy.');
  return Array.isArray(body)?body[0]||null:null;
}
function answerFor(question,date,field,row){
  const readable=new Date(`${date}T00:00:00`).toLocaleDateString('en-PH',{year:'numeric',month:'long',day:'numeric'});
  if(!row)return `Wala akong nakitang attendance record mo noong ${readable}. Maaaring walang na-save na attendance para sa petsang iyon.`;
  if(field==='all'){
    const order=['time_in','lunch_break_out','lunch_break_in','coffee_break_out','coffee_break_in','time_out'];
    const lines=order.map(k=>`${LABELS[k]}: ${formatTime(row[k])||'No record'}`);
    return `Ito ang attendance record mo noong ${readable}:\n${lines.join('\n')}`;
  }
  const value=row[field];
  if(!value)return `May attendance row ka noong ${readable}, pero walang naitalang ${LABELS[field]} time.`;
  return `Ang ${LABELS[field]} mo noong ${readable} ay ${formatTime(value)}.`;
}

module.exports = async (req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Method not allowed'});}
  try{
    const auth=req.headers.authorization||'';const token=auth.startsWith('Bearer ')?auth.slice(7):'';
    if(!token)return res.status(401).json({error:'Kailangan mong mag-login muna.'});
    const question=String(req.body?.question||'').trim();if(!question||question.length>500)return res.status(400).json({error:'Maglagay ng tanong na hanggang 500 characters.'});
    const user=await getEmployee(token);
    // Attendance-focused free fallback: understands common English/Tagalog date and field questions.
    const date=parseDate(question);const field=findField(question);
    if(!date)return res.status(200).json({answer:'Anong petsa ang gusto mong tingnan? Halimbawa: “November 1, 2026”.'});
    if(!field)return res.status(200).json({answer:'Anong attendance time ang hinahanap mo? Maaari mong itanong ang Time In, Time Out, LB Out/In, CB Out/In, o buong attendance record.'});
    const row=await getAttendance(token,user.id,date);
    return res.status(200).json({answer:answerFor(question,date,field,row)});
  }catch(err){console.error('Esy error:',err);return res.status(500).json({error:err.message||'May nangyaring error.'});}
};
