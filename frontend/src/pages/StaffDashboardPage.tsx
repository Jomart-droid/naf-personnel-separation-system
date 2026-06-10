import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ClipboardCheck, ClipboardEdit, FileText, LogOut, Printer, Search, Send, ShieldCheck, UsersRound, Clock3, UploadCloud, Menu, Bell, Mail, MapPin, BarChart3, Settings, UserCog, FolderOpen, Award, CalendarDays, Activity, Inbox, Eye } from 'lucide-react';
import { staffApi } from '../api';
import nafLogo from '../assets/naf-logo.png';
import Toast from '../components/Toast';
import SignaturePad from '../components/SignaturePad';

type Staff = { id: number; username: string; role: 'ADMIN' | 'PMG' | 'PAG' | 'PIG'; displayName: string; serviceNumber?: string; rank?: string; pmgRole?: 'ADMIN' | 'CLERK'; isActive?: boolean; lastLoginAt?: string; lastLoginIp?: string; createdAt?: string };
type CategoryFilter = 'all' | 'Officer' | 'Airman/Airwoman';
type ApplicationView = 'active' | 'rejected' | 'completed';

type AppRecord = Record<string, any> & {
  id: number;
  fullName?: string;
  serviceNo?: string;
  rank?: string;
  category?: string;
  lastUnit?: string;
  afs?: string;
  status?: string;
  pmgStatus?: string;
  pagStatus?: string;
  pigStatus?: string;
  form9bStatus?: string;
  discrepancies?: any[];
  ageStatus?: 'normal' | 'warning' | 'critical';
  ageLabel?: string;
  daysSinceLastAction?: number;
  lastActionAt?: string;
  currentStage?: string;
  requiresAttention?: boolean;
  attentionReason?: string;
};

const emptyMaster: any = {
  fullName: '', serviceNumber: '', personnelCategory: 'Officer', rankOnRetirement: '', lastUnit: '', afs: '', setIntake: '',
  dateOfBirth: '', dateOfLastPromotion: '', tradeCategoryAndDate: '', authorityForRetirement: '', reasonAndTypeOfRetirement: '',
  stateOfOrigin: '', dateOfEnlistmentReenlistment: '', certifyingFullName: '', certifyingRank: '', certifyingDate: '', certifyingOfficerSignature: ''
};

const OFFICER_RANKS = ['Pilot Officer','Flying Officer','Flight Lieutenant','Squadron Leader','Wing Commander','Group Captain','Air Commodore','Air Vice Marshal','Air Marshal','Air Chief Marshal'];
const AIRMEN_RANKS = ['Aircraftman / Aircraftwoman','Lance Corporal','Corporal','Sergeant','Flight Sergeant','Warrant Officer','Master Warrant Officer','Air Warrant Officer'];
const ALL_NAF_RANKS = [...OFFICER_RANKS, ...AIRMEN_RANKS];
const NAF_UNITS = ['Air Safety and Standard Centre - ABUJA','Airpower Centre of Excellence - ABUJA','AFIT - KADUNA','AFRDC - OSHOGBO','NADC - IKEJA','AWC NAF - MAKURDI','011 PAF - ABUJA','013 QRF - MINNA','015 SIG - IKEJA','041 CD - SHASHA LAGOS','051 PMG - IKEJA','053 NAF CAMP - ABUJA','055 NAF CAMP - LAGOS','057 PIG - IKEJA','061 AEROMEDICAL CENTRE - KADUNA','063 SPECIALIST HOSPITAL - ABUJA','081 PAG - IKEJA','101 ADG - MAKURDI','103 STG - YOLA','115 SOG - PORT HARCOURT','105 CG - MAIDUGURI','107 AMG - BENIN','109 CRG - GOMBE','119 FOB - SOKOTO','120 FPG - MAKURDI','131 ENGR GP - MAKURDI','141 COMMS GP - MAKURDI','151 BSG - MAKURDI','153 BSG - YOLA','155 BSG - ENUGU','161 NAFH - MAKURDI','163 NAFH - YOLA','201 CG - BAUCHI','203 ISR GP - YOLA','301 HAG - IKEJA','303 MAG - ILORIN','305 SMG - CALABAR','307 EAG - ABUJA','401 FTS - KADUNA','403 FTS - KANO','405 HCTG - ENUGU','407 ACTG - KAINJI','541 COMMS GP - ENUGU','551 NAF STN - JOS','613 FPG - IKEJA','631 ACMD - IKEJA','641 COMMS GP - IKEJA','651 BSG - IKEJA','661 NAFH - IKEJA'];

function useDarkMode(): [boolean, (next: boolean) => void] {
  const [darkMode, setDarkModeState] = useState(() => localStorage.getItem('nafUiTheme') === 'dark');
  useEffect(() => {
    document.documentElement.classList.toggle('naf-dark', darkMode);
    localStorage.setItem('nafUiTheme', darkMode ? 'dark' : 'light');
  }, [darkMode]);
  return [darkMode, setDarkModeState];
}

const NIGERIAN_STATES = ['Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno','Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','FCT','Gombe','Imo','Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara','Lagos','Nasarawa','Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers','Sokoto','Taraba','Yobe','Zamfara'];

const LGAS_BY_STATE: Record<string,string[]> = {
  Abia:['Aba North','Aba South','Arochukwu','Bende','Ikwuano','Isiala Ngwa North','Isiala Ngwa South','Isuikwuato','Obi Ngwa','Ohafia','Osisioma','Ugwunagbo','Ukwa East','Ukwa West','Umuahia North','Umuahia South','Umu Nneochi'],
  Adamawa:['Demsa','Fufore','Ganye','Girei','Gombi','Guyuk','Hong','Jada','Lamurde','Madagali','Maiha','Mayo Belwa','Michika','Mubi North','Mubi South','Numan','Shelleng','Song','Toungo','Yola North','Yola South'],
  'Akwa Ibom':['Abak','Eastern Obolo','Eket','Esit Eket','Essien Udim','Etim Ekpo','Etinan','Ibeno','Ibesikpo Asutan','Ibiono-Ibom','Ika','Ikono','Ikot Abasi','Ikot Ekpene','Ini','Itu','Mbo','Mkpat-Enin','Nsit-Atai','Nsit-Ibom','Nsit-Ubium','Obot Akara','Okobo','Onna','Oron','Oruk Anam','Udung-Uko','Ukanafun','Uruan','Urue-Offong/Oruko','Uyo'],
  Anambra:['Aguata','Anambra East','Anambra West','Anaocha','Awka North','Awka South','Ayamelum','Dunukofia','Ekwusigo','Idemili North','Idemili South','Ihiala','Njikoka','Nnewi North','Nnewi South','Ogbaru','Onitsha North','Onitsha South','Orumba North','Orumba South','Oyi'],
  Bauchi:['Alkaleri','Bauchi','Bogoro','Damban','Darazo','Dass','Gamawa','Ganjuwa','Giade','Itas/Gadau','Jamaare','Katagum','Kirfi','Misau','Ningi','Shira','Tafawa Balewa','Toro','Warji','Zaki'],
  Bayelsa:['Brass','Ekeremor','Kolokuma/Opokuma','Nembe','Ogbia','Sagbama','Southern Ijaw','Yenagoa'],
  Benue:['Ado','Agatu','Apa','Buruku','Gboko','Guma','Gwer East','Gwer West','Katsina-Ala','Konshisha','Kwande','Logo','Makurdi','Obi','Ogbadibo','Ohimini','Oju','Okpokwu','Oturkpo','Tarka','Ukum','Ushongo','Vandeikya'],
  Borno:['Abadam','Askira/Uba','Bama','Bayo','Biu','Chibok','Damboa','Dikwa','Gubio','Guzamala','Gwoza','Hawul','Jere','Kaga','Kala/Balge','Konduga','Kukawa','Kwaya Kusar','Mafa','Magumeri','Maiduguri','Marte','Mobbar','Monguno','Ngala','Nganzai','Shani'],
  'Cross River':['Abi','Akamkpa','Akpabuyo','Bakassi','Bekwarra','Biase','Boki','Calabar Municipal','Calabar South','Etung','Ikom','Obanliku','Obubra','Obudu','Odukpani','Ogoja','Yakurr','Yala'],
  Delta:['Aniocha North','Aniocha South','Bomadi','Burutu','Ethiope East','Ethiope West','Ika North East','Ika South','Isoko North','Isoko South','Ndokwa East','Ndokwa West','Okpe','Oshimili North','Oshimili South','Patani','Sapele','Udu','Ughelli North','Ughelli South','Ukwuani','Uvwie','Warri North','Warri South','Warri South West'],
  Ebonyi:['Abakaliki','Afikpo North','Afikpo South','Ebonyi','Ezza North','Ezza South','Ikwo','Ishielu','Ivo','Izzi','Ohaozara','Ohaukwu','Onicha'],
  Edo:['Akoko-Edo','Egor','Esan Central','Esan North-East','Esan South-East','Esan West','Etsako Central','Etsako East','Etsako West','Igueben','Ikpoba Okha','Orhionmwon','Oredo','Ovia North-East','Ovia South-West','Owan East','Owan West','Uhunmwonde'],
  Ekiti:['Ado Ekiti','Efon','Ekiti East','Ekiti South-West','Ekiti West','Emure','Gbonyin','Ido Osi','Ijero','Ikere','Ikole','Ilejemeje','Irepodun/Ifelodun','Ise/Orun','Moba','Oye'],
  Enugu:['Aninri','Awgu','Enugu East','Enugu North','Enugu South','Ezeagu','Igbo Etiti','Igbo Eze North','Igbo Eze South','Isi Uzo','Nkanu East','Nkanu West','Nsukka','Oji River','Udenu','Udi','Uzo Uwani'],
  FCT:['Abaji','Bwari','Gwagwalada','Kuje','Kwali','Municipal Area Council'],
  Gombe:['Akko','Balanga','Billiri','Dukku','Funakaye','Gombe','Kaltungo','Kwami','Nafada','Shongom','Yamaltu/Deba'],
  Imo:['Aboh Mbaise','Ahiazu Mbaise','Ehime Mbano','Ezinihitte','Ideato North','Ideato South','Ihitte/Uboma','Ikeduru','Isiala Mbano','Isu','Mbaitoli','Ngor Okpala','Njaba','Nkwerre','Nwangele','Obowo','Oguta','Ohaji/Egbema','Okigwe','Orlu','Orsu','Oru East','Oru West','Owerri Municipal','Owerri North','Owerri West','Unuimo'],
  Jigawa:['Auyo','Babura','Biriniwa','Birnin Kudu','Buji','Dutse','Gagarawa','Garki','Gumel','Guri','Gwaram','Gwiwa','Hadejia','Jahun','Kafin Hausa','Kazaure','Kiri Kasama','Kiyawa','Kaugama','Maigatari','Malam Madori','Miga','Ringim','Roni','Sule Tankarkar','Taura','Yankwashi'],
  Kaduna:['Birnin Gwari','Chikun','Giwa','Igabi','Ikara','Jaba','Jema’a','Kachia','Kaduna North','Kaduna South','Kagarko','Kajuru','Kaura','Kauru','Kubau','Kudan','Lere','Makarfi','Sabon Gari','Sanga','Soba','Zangon Kataf','Zaria'],
  Kano:['Ajingi','Albasu','Bagwai','Bebeji','Bichi','Bunkure','Dala','Dambatta','Dawakin Kudu','Dawakin Tofa','Doguwa','Fagge','Gabasawa','Garko','Garun Mallam','Gaya','Gezawa','Gwale','Gwarzo','Kabo','Kano Municipal','Karaye','Kibiya','Kiru','Kumbotso','Kunchi','Kura','Madobi','Makoda','Minjibir','Nasarawa','Rano','Rimin Gado','Rogo','Shanono','Sumaila','Takai','Tarauni','Tofa','Tsanyawa','Tudun Wada','Ungogo','Warawa','Wudil'],
  Katsina:['Bakori','Batagarawa','Batsari','Baure','Bindawa','Charanchi','Dandume','Danja','Dan Musa','Daura','Dutsi','Dutsin-Ma','Faskari','Funtua','Ingawa','Jibia','Kafur','Kaita','Kankara','Kankia','Katsina','Kurfi','Kusada','MaiAdua','Malumfashi','Mani','Mashi','Matazu','Musawa','Rimi','Sabuwa','Safana','Sandamu','Zango'],
  Kebbi:['Aleiro','Arewa Dandi','Argungu','Augie','Bagudo','Birnin Kebbi','Bunza','Dandi','Fakai','Gwandu','Jega','Kalgo','Koko/Besse','Maiyama','Ngaski','Sakaba','Shanga','Suru','Wasagu/Danko','Yauri','Zuru'],
  Kogi:['Adavi','Ajaokuta','Ankpa','Bassa','Dekina','Ibaji','Idah','Igalamela Odolu','Ijumu','Kabba/Bunu','Kogi','Lokoja','Mopa-Muro','Ofu','Ogori/Magongo','Okehi','Okene','Olamaboro','Omala','Yagba East','Yagba West'],
  Kwara:['Asa','Baruten','Edu','Ekiti','Ifelodun','Ilorin East','Ilorin South','Ilorin West','Irepodun','Isin','Kaiama','Moro','Offa','Oke Ero','Oyun','Pategi'],
  Lagos:['Agege','Ajeromi-Ifelodun','Alimosho','Amuwo-Odofin','Apapa','Badagry','Epe','Eti-Osa','Ibeju-Lekki','Ifako-Ijaiye','Ikeja','Ikorodu','Kosofe','Lagos Island','Lagos Mainland','Mushin','Ojo','Oshodi-Isolo','Shomolu','Surulere'],
  Nasarawa:['Akwanga','Awe','Doma','Karu','Keana','Keffi','Kokona','Lafia','Nasarawa','Nasarawa Egon','Obi','Toto','Wamba'],
  Niger:['Agaie','Agwara','Bida','Borgu','Bosso','Chanchaga','Edati','Gbako','Gurara','Katcha','Kontagora','Lapai','Lavun','Magama','Mariga','Mashegu','Mokwa','Moya','Paikoro','Rafi','Rijau','Shiroro','Suleja','Tafa','Wushishi'],
  Ogun:['Abeokuta North','Abeokuta South','Ado-Odo/Ota','Ewekoro','Ifo','Ijebu East','Ijebu North','Ijebu North East','Ijebu Ode','Ikenne','Imeko Afon','Ipokia','Obafemi Owode','Odeda','Odogbolu','Ogun Waterside','Remo North','Sagamu','Yewa North','Yewa South'],
  Ondo:['Akoko North-East','Akoko North-West','Akoko South-East','Akoko South-West','Akure North','Akure South','Ese Odo','Idanre','Ifedore','Ilaje','Ile Oluji/Okeigbo','Irele','Odigbo','Okitipupa','Ondo East','Ondo West','Ose','Owo'],
  Osun:['Atakunmosa East','Atakunmosa West','Aiyedaade','Aiyedire','Boluwaduro','Boripe','Ede North','Ede South','Egbedore','Ejigbo','Ife Central','Ife East','Ife North','Ife South','Ifedayo','Ifelodun','Ila','Ilesa East','Ilesa West','Irepodun','Irewole','Isokan','Iwo','Obokun','Odo Otin','Ola Oluwa','Olorunda','Oriade','Orolu','Osogbo'],
  Oyo:['Afijio','Akinyele','Atiba','Atisbo','Egbeda','Ibadan North','Ibadan North-East','Ibadan North-West','Ibadan South-East','Ibadan South-West','Ibarapa Central','Ibarapa East','Ibarapa North','Ido','Irepo','Iseyin','Itesiwaju','Iwajowa','Kajola','Lagelu','Ogbomosho North','Ogbomosho South','Ogo Oluwa','Olorunsogo','Oluyole','Ona Ara','Orelope','Ori Ire','Oyo East','Oyo West','Saki East','Saki West','Surulere'],
  Plateau:['Barkin Ladi','Bassa','Bokkos','Jos East','Jos North','Jos South','Kanam','Kanke','Langtang North','Langtang South','Mangu','Mikang','Pankshin','Qua’an Pan','Riyom','Shendam','Wase'],
  Rivers:['Abua/Odual','Ahoada East','Ahoada West','Akuku-Toru','Andoni','Asari-Toru','Bonny','Degema','Eleme','Emohua','Etche','Gokana','Ikwerre','Khana','Obio/Akpor','Ogba/Egbema/Ndoni','Ogu/Bolo','Okrika','Omuma','Opobo/Nkoro','Oyigbo','Port Harcourt','Tai'],
  Sokoto:['Binji','Bodinga','Dange Shuni','Gada','Goronyo','Gudu','Gwadabawa','Illela','Isa','Kebbe','Kware','Rabah','Sabon Birni','Shagari','Silame','Sokoto North','Sokoto South','Tambuwal','Tangaza','Tureta','Wamako','Wurno','Yabo'],
  Taraba:['Ardo Kola','Bali','Donga','Gashaka','Gassol','Ibi','Jalingo','Karim Lamido','Kurmi','Lau','Sardauna','Takum','Ussa','Wukari','Yorro','Zing'],
  Yobe:['Bade','Bursari','Damaturu','Fika','Fune','Geidam','Gujba','Gulani','Jakusko','Karasuwa','Machina','Nangere','Nguru','Potiskum','Tarmuwa','Yunusari','Yusufari'],
  Zamfara:['Anka','Bakura','Birnin Magaji/Kiyaw','Bukkuyum','Bungudu','Gummi','Gusau','Kaura Namoda','Maradun','Maru','Shinkafi','Talata Mafara','Chafe','Zurmi']
};

export default function StaffDashboardPage() {
  const [staff, setStaff] = useState<Staff | null>(null);
  const [apps, setApps] = useState<AppRecord[]>([]);
  const [appMeta, setAppMeta] = useState<any>({ page: 1, pageSize: 20, total: 0, pages: 1 });
  const [queryInbox, setQueryInbox] = useState<any[]>([]);
  const [selected, setSelected] = useState<AppRecord | null>(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [applicationView, setApplicationView] = useState<ApplicationView>('active');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [queue, setQueue] = useState('all');
  const [q, setQ] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [master, setMaster] = useState<any>(emptyMaster);
  const [personnelRecords, setPersonnelRecords] = useState<any[]>([]);
  const [signalRows, setSignalRows] = useState<any[]>([]);
  const [signalForm, setSignalForm] = useState<any>({ fullName: '', serviceNumber: '', signalReference: '', rank: '', category: 'Officers', retirementDate: '', note: '' });
  const [auditRows, setAuditRows] = useState<any[]>([]);
  const [auditMeta, setAuditMeta] = useState<any>({ page: 1, perPage: 20, total: 0, totalPages: 1 });
  const [auditFilter, setAuditFilter] = useState<any>({ fromDate: '', toDate: '' });
  const [applicantAccounts, setApplicantAccounts] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [uploadRows, setUploadRows] = useState<any[]>([]);
  const [pmgUsers, setPmgUsers] = useState<any[]>([]);
  const [newPmgUser, setNewPmgUser] = useState<any>({ name: '', serviceNumber: '', rank: '', username: '', password: '', pmgRole: 'CLERK' });
  const [settings, setSettings] = useState<any>({ theme: 'Standard military blue', defaultCertificateLocation: 'NAF Base Abuja', dashboardDensity: 'Comfortable' });
  const [navOpen, setNavOpen] = useState(false);
  const [darkMode, setDarkMode] = useDarkMode();

  async function load() {
    try {
      setError('');
      const me = await staffApi.me();
      setStaff(me.staff);
      const r = await staffApi.applications('?page=1&page_size=20');
      const list = r.applications || [];
      setAppMeta(r.pagination || { page: 1, pageSize: list.length, total: list.length, pages: 1 });
      const isPmgAdmin = me.staff?.role === 'PMG' && me.staff?.pmgRole === 'ADMIN';
      const isPmgStaff = me.staff?.role === 'PMG';
      const qi = isPmgStaff ? await staffApi.queries('?page=1&page_size=20') : { queries: [] };
      const pr = isPmgStaff ? await staffApi.listPersonnel('?page=1&page_size=20') : { personnel: [] };
      const sr = isPmgStaff ? await staffApi.retirementSignals('?page=1&page_size=20') : { signals: [] };
      const al = isPmgAdmin ? await staffApi.auditLogs('?page=1&per_page=20') : { logs: [], page: 1, perPage: 20, total: 0, totalPages: 1 };
      const aa = isPmgAdmin ? await staffApi.applicantAccounts('?page=1&page_size=20') : { users: [] };
      const nf = await staffApi.notifications('?page=1&page_size=20').catch(() => ({ notifications: [] }));
      const up = isPmgStaff ? await staffApi.pmgUploads('?page=1&page_size=20').catch(() => ({ uploads: [] })) : { uploads: [] };
      const users = isPmgAdmin ? await staffApi.pmgUsers('?page=1&page_size=20').catch(() => ({ users: [] })) : { users: [] };
      const st = isPmgAdmin ? await staffApi.getSettings().catch(() => ({ settings: {}, systemControls: null })) : { settings: {}, systemControls: null };
      setQueryInbox(qi.queries || []);
      setPersonnelRecords(pr.personnel || []);
      setSignalRows(sr.signals || []);
      setAuditRows(al.logs || []);
      setApplicantAccounts(aa.users || []);
      setAuditMeta({ page: al.page || 1, perPage: al.perPage || 20, total: al.total || 0, totalPages: al.totalPages || 1 });
      setNotifications(nf.notifications || []);
      setUploadRows(up.uploads || []);
      setPmgUsers(users.users || []);
      setSettings((cur:any) => ({ ...cur, ...(st.settings || {}), systemControls: st.systemControls || cur.systemControls }));
      setApps(list);
      setSelected((cur) => (cur ? list.find((x: AppRecord) => x.id === cur.id) || cur : list[0] || null));
    } catch (e: any) {
      setError(e.message || 'Unable to load staff dashboard');
    }
  }


  async function loadAudit(page = 1, filters = auditFilter) {
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('per_page', '20');
      if (filters.fromDate) params.set('from_date', filters.fromDate);
      if (filters.toDate) params.set('to_date', filters.toDate);
      const al = await staffApi.auditLogs(`?${params.toString()}`);
      setAuditRows(al.logs || []);
      setAuditMeta({ page: al.page || page, perPage: al.perPage || 20, total: al.total || 0, totalPages: al.totalPages || 1 });
    } catch (e:any) {
      setError(e.message || 'Unable to load audit logs');
    }
  }

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return apps.filter((a) => {
      const viewOk = applicationView === 'active' ? isActiveApplication(a) : applicationView === 'rejected' ? isRejectedApplication(a) : isCompletedApplication(a);
      const catOk = category === 'all' || appCategory(a) === category;
      const queueOk = queue === 'all' || matchesQueue(a, queue);
      const text = `${a.fullName || ''} ${a.serviceNo || ''} ${a.rank || ''} ${a.lastUnit || ''} ${a.afs || ''} ${a.pmgStatus || ''} ${a.rejectionReason || ''}`.toLowerCase();
      return viewOk && catOk && queueOk && (!query || text.includes(query));
    });
  }, [apps, category, queue, q, applicationView]);

  const stats = useMemo(() => buildStats(apps), [apps]);

  async function run(action: () => Promise<any>) {
    try {
      setError(''); setNotice('');
      const r = await action();
      setNotice(r.message || 'Action completed');
      await load();
    } catch (e: any) {
      setError(e.message || 'Action failed');
    }
  }

  function logout() {
    localStorage.removeItem('nafStaffToken');
    localStorage.removeItem('nafStaff');
    window.location.href = '/admin';
  }

  if (!staff) {
    return <div className="min-h-screen bg-sky-950 p-8 text-white">Loading staff console...</div>;
  }

  const isPmgAdmin = staff.role === 'PMG' && staff.pmgRole === 'ADMIN';

  if (staff.role !== 'PMG') {
    return <LimitedStaffView staff={staff} apps={apps} selected={selected} setSelected={setSelected} run={run} note={note} setNote={setNote} logout={logout} error={error} notice={notice} />;
  }

  return (
    <main className="min-h-screen bg-[#f4f8fc] text-slate-900"><Toast message={notice} type="success" onClose={() => setNotice('')} /><Toast message={error} type="error" onClose={() => setError('')} />
      {navOpen && <button aria-label="Close navigation" className="fixed inset-0 z-30 bg-slate-950/45 lg:hidden" onClick={() => setNavOpen(false)} />}
      <div className="min-h-screen lg:grid lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)]">
        <aside className={`world-sidebar fixed inset-y-0 left-0 z-40 w-[280px] p-4 text-white transition-transform duration-300 lg:sticky lg:top-0 lg:translate-x-0 ${navOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="flex items-center gap-3 rounded-3xl bg-white/10 p-3 ring-1 ring-white/10">
            <img src={nafLogo} className="h-16 w-16 object-contain" />
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-sky-200">NAF P.S.M.S</p>
              <h1 className="text-lg font-black leading-tight">Personnel Separation</h1>
              <p className="text-xs font-bold text-sky-100">Management System</p>
            </div>
          </div>
          <nav className="mt-7 space-y-6">
             <NavGroup title="Main Menu" items={[
              ['dashboard','Dashboard', <Activity className="h-5 w-5"/>], ['signal','Retirement Signals', <UsersRound className="h-5 w-5"/>], ['nok_claims','NOK / Deceased Claims', <Inbox className="h-5 w-5"/>], ['certificates','Digital Service Certificate', <Award className="h-5 w-5"/>], ['certifying_officer','Certifying Officer', <ShieldCheck className="h-5 w-5"/>], ['uploads','Documents', <FolderOpen className="h-5 w-5"/>]
            ]} activeTab={activeTab} setActiveTab={setActiveTab} close={() => setNavOpen(false)} />
            <ApplicationsDropdown activeTab={activeTab} setActiveTab={setActiveTab} applicationView={applicationView} setApplicationView={setApplicationView} apps={apps} close={() => setNavOpen(false)} />
            <NavGroup title="Operations" items={[
              ['notifications',`Notifications (${notifications.length})`, <Bell className="h-5 w-5"/>], ['registry','Form 9B Registry', <FileText className="h-5 w-5"/>], ['queries','Query Inbox', <Inbox className="h-5 w-5"/>], ['form9b','Approve Form 9B', <Award className="h-5 w-5"/>], ['clearance','Clearance Control', <Send className="h-5 w-5"/>], ['operations','Bulk Operations', <ClipboardCheck className="h-5 w-5"/>], ['bulk','Bulk Room', <ShieldCheck className="h-5 w-5"/>]
            ]} activeTab={activeTab} setActiveTab={setActiveTab} close={() => setNavOpen(false)} />
            <NavGroup title="System" items={isPmgAdmin ? [
              ['staff','PMG Users & Roles', <UserCog className="h-5 w-5"/>], ['applicant_accounts','Applicant Login Details', <UsersRound className="h-5 w-5"/>], ['reports','Reports & Analytics', <BarChart3 className="h-5 w-5"/>], ['audit','Audit Trail / Export', <ShieldCheck className="h-5 w-5"/>], ['settings','System Settings', <Settings className="h-5 w-5"/>]
            ] : [['settings','Settings', <Settings className="h-5 w-5"/>]]} activeTab={activeTab} setActiveTab={setActiveTab} close={() => setNavOpen(false)} />
          </nav>
          <div className="mt-8 rounded-3xl border border-white/10 bg-white/10 p-4"><p className="text-xs font-black uppercase text-sky-200">Signed in</p><p className="mt-1 font-black">{staff.rank || 'Staff'} {staff.displayName}</p><p className="text-sm text-sky-100">PMG {staff.pmgRole || 'CLERK'}</p></div>
          <button onClick={logout} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 font-black hover:bg-red-600"><LogOut className="h-4 w-4"/> Logout</button>
        </aside>

        <section className="dashboard-shell min-w-0 p-4 sm:p-5 lg:p-8">
          <header className="world-topbar sticky top-0 z-20 -mx-4 -mt-4 mb-5 flex items-center gap-3 border-b border-slate-200/80 bg-white/85 px-4 py-3 backdrop-blur-xl sm:-mx-5 sm:-mt-5 sm:px-5 lg:-mx-8 lg:-mt-8 lg:px-8">
            <button onClick={() => setNavOpen(true)} className="rounded-2xl bg-slate-100 p-3 text-slate-800 lg:hidden"><Menu className="h-5 w-5"/></button>
            <div className="hidden min-w-0 flex-1 items-center gap-2 rounded-2xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200 md:flex"><Search className="h-5 w-5 text-slate-400"/><input value={q} onChange={(e)=>setQ(e.target.value)} className="w-full bg-transparent text-sm font-semibold outline-none" placeholder="Search applicants, service no, rank, unit..." /></div>
            <button onClick={() => setDarkMode(!darkMode)} className="rounded-2xl bg-slate-50 px-3 py-3 text-sm font-black text-slate-700 ring-1 ring-slate-200" title="Toggle dark mode">{darkMode ? ' Light' : ' Dark'}</button>
            <button onClick={() => setActiveTab('certificates')} className="relative rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200"><Mail className="h-5 w-5 text-slate-700"/><span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 text-xs font-black text-white">{stats.certificateReady || 0}</span></button>
            <button onClick={() => setActiveTab('notifications')} className="relative rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200"><Bell className="h-5 w-5 text-slate-700"/><span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 text-xs font-black text-white">{notifications.length}</span></button>
            <div className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200"><img src={nafLogo} className="h-9 w-9 object-contain"/><div className="hidden sm:block"><p className="text-sm font-black leading-tight">{staff.displayName}</p><p className="text-xs font-bold text-slate-500">PMG {staff.pmgRole || 'CLERK'}</p></div></div>
          </header>
          <div className="mobile-admin-search mb-4 flex items-center gap-2 rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-slate-200 md:hidden"><Search className="h-5 w-5 text-slate-400"/><input value={q} onChange={(e)=>setQ(e.target.value)} className="w-full bg-transparent text-sm font-semibold outline-none" placeholder="Search applicants, service no, rank, unit..." /></div>
          <section className="mb-5 grid gap-4 xl:grid-cols-[1fr_auto]">
            <div>
              <p className="text-sm font-black uppercase tracking-widest text-sky-700">NAF Personnel Separation System</p>
              <h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950 sm:text-4xl">Hi, {staff.displayName} </h2>
              <p className="mt-1 max-w-4xl text-sm font-semibold text-slate-500 sm:text-base">PMG workspace for retirement signals</p>
            </div>
            <div className="flex items-center gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200"><CalendarDays className="h-6 w-6 text-sky-700"/><div><p className="font-black">{new Date().toLocaleDateString()}</p><p className="text-xs font-bold text-slate-500">System date</p></div></div>
          </section>

          {activeTab === 'dashboard' && <PMGDashboard stats={stats} apps={apps} appMeta={appMeta} setSelected={setSelected} setActiveTab={setActiveTab} />}
          {activeTab === 'notifications' && <NotificationsPanel rows={notifications} apps={apps} setSelected={setSelected} setActiveTab={setActiveTab} />}
          {activeTab === 'certificates' && <CertificateNotificationCenter apps={retirementApps(apps)} run={run} />}
          {activeTab === 'nok_claims' && <NokClaimsPanel apps={nokApps(apps)} run={run} staffRole="PMG" />}
          {activeTab === 'certifying_officer' && <CertifyingOfficerPanel run={run} />}
          {activeTab === 'signal' && <RetirementSignalWorkspace rows={signalRows} form={signalForm} setForm={setSignalForm} save={() => run(() => staffApi.saveRetirementSignal(signalForm))} run={run} />}
          {activeTab === 'registry' && <RegistryWorkspace records={personnelRecords} master={master} setMaster={setMaster} save={() => run(() => staffApi.savePersonnel(master))} />}
          {activeTab === 'review' && <ReviewWorkspace applicationView={applicationView} setApplicationView={setApplicationView} allApps={apps} appMeta={appMeta} category={category} setCategory={setCategory} queue={queue} setQueue={setQueue} q={q} setQ={setQ} apps={filtered} selected={selected} setSelected={setSelected} run={run} note={note} setNote={setNote} setError={setError} />}
          {activeTab === 'queries' && <QueryInbox queries={queryInbox} apps={apps} run={run} />}
          {activeTab === 'uploads' && <PMGUploadsPanel rows={uploadRows} apps={apps} setSelected={setSelected} setActiveTab={setActiveTab} run={run} />}
          {activeTab === 'form9b' && <Form9BApproval selected={selected} run={run} note={note} setNote={setNote} />}
          {activeTab === 'clearance' && <ClearanceControl selected={selected} run={run} />}
          {activeTab === 'operations' && <BulkOperations apps={filtered} run={run} />}
          {activeTab === 'bulk' && <BulkRoom apps={apps} setSelected={setSelected} setActiveTab={setActiveTab} run={run} />}
          {isPmgAdmin && activeTab === 'staff' && <PmgStaffUsersPanel rows={pmgUsers} form={newPmgUser} setForm={setNewPmgUser} create={() => run(() => staffApi.createPmgUser(newPmgUser))} run={run} currentStaff={staff} />}
          {isPmgAdmin && activeTab === 'applicant_accounts' && <ApplicantLoginDetailsPanel rows={applicantAccounts} refresh={load} run={run} />}
          {isPmgAdmin && activeTab === 'audit' && <AuditLogPanel rows={auditRows} meta={auditMeta} filter={auditFilter} setFilter={setAuditFilter} loadAudit={loadAudit} />}
          {isPmgAdmin && activeTab === 'settings' && <SettingsPanel staff={staff} settings={settings} setSettings={setSettings} save={() => run(() => staffApi.saveSettings(stripSystemSettings(settings)))} run={run} />}
          {!isPmgAdmin && activeTab === 'settings' && <ClerkSettingsPanel staff={staff} run={run} />}
          {isPmgAdmin && activeTab === 'reports' && <Reports apps={filtered} appMeta={appMeta} category={category} setCategory={setCategory} q={q} setQ={setQ} />}
        </section>
      </div>
    </main>
  );
}

function PMGDashboard({ stats, apps, appMeta, setSelected, setActiveTab }: any) {
  const officerQueue = apps.filter((a: AppRecord) => appCategory(a) === 'Officer' && needsPmgReview(a)).slice(0, 5);
  const airmenQueue = apps.filter((a: AppRecord) => appCategory(a) === 'Airman/Airwoman' && needsPmgReview(a)).slice(0, 5);
  const completed = apps.filter((a: AppRecord) => matchesQueue(a, 'completed')).length;
  const pending = apps.filter((a: AppRecord) => needsPmgReview(a)).length;
  const attention = apps.filter((a: AppRecord) => a.requiresAttention).sort((a: AppRecord,b: AppRecord)=>(b.daysSinceLastAction||0)-(a.daysSinceLastAction||0));
  const stuck = apps.filter((a: AppRecord) => a.ageStatus === 'critical').length;
  const aging = apps.filter((a: AppRecord) => a.ageStatus === 'warning').length;
  const certificatesReady = stats.certificateReady || apps.filter((a: AppRecord) => String(a.form9bStatus || '').toLowerCase().includes('approved') || String(a.status || '').toLowerCase().includes('certificate')).length;
  const returned = apps.filter((a: AppRecord) => String(a.pmgStatus || '').toLowerCase().includes('reject') || String(a.pmgStatus || '').toLowerCase().includes('query')).length;
  const stageCounts = buildWorkflowStageCounts(apps);
  return <div className="space-y-6">
    <PMGCommandHero stats={stats} apps={apps} stageCounts={stageCounts} setActiveTab={setActiveTab} />
    <div className="world-kpi-grid">
      <WorldKpi icon={<UsersRound className="h-6 w-6"/>} label="Retirement Signals" value={stats.signalTotal || apps.length} hint="Total signal records" trend="up" onClick={()=>setActiveTab('signal')} />
      <WorldKpi icon={<CheckCircle2 className="h-6 w-6"/>} label="Registered Applicants" value={(appMeta?.total || apps.length).toLocaleString()} hint="Applicant accounts" trend="wave" tone="emerald" onClick={()=>setActiveTab('review')} />
      <WorldKpi icon={<ClipboardEdit className="h-6 w-6"/>} label="Applications" value={pending.toLocaleString()} hint="Under review / process" trend="up" tone="amber" onClick={()=>setActiveTab('review')} />
      <WorldKpi icon={<Inbox className="h-6 w-6"/>} label="NOK Claims" value={nokApps(apps).length} hint="Deceased personnel claims" trend="wave" tone="purple" onClick={()=>setActiveTab('nok_claims')} />
      <WorldKpi icon={<Award className="h-6 w-6"/>} label="Certificates Ready" value={certificatesReady} hint="Ready for notification" trend="wave" tone="purple" onClick={()=>setActiveTab('certificates')} />
      <WorldKpi icon={<ShieldCheck className="h-6 w-6"/>} label="Completed" value={completed.toLocaleString()} hint="All completed" trend="up" tone="cyan" onClick={()=>setActiveTab('bulk')} />
      <WorldKpi icon={<AlertTriangle className="h-6 w-6"/>} label="Overdue" value={stuck} hint="Requires attention" trend="down" tone="red" onClick={()=>setActiveTab('review')} />
    </div>

    <div className="grid gap-5 2xl:grid-cols-[1.35fr_.9fr_.95fr]">
      <ProcessHealthBoard stageCounts={stageCounts} apps={apps} setActiveTab={setActiveTab} />
      <StatusDonut total={apps.length || 0} pending={pending} completed={completed} returned={returned} />
      <RecentActivitiesPanel apps={apps} setSelected={setSelected} setActiveTab={setActiveTab} />
    </div>

    <div className="grid gap-5 2xl:grid-cols-[1.45fr_.95fr]">
      <RecentApplicationsTable apps={apps.slice(0, 7)} setSelected={setSelected} setActiveTab={setActiveTab} />
      <QuickActions setActiveTab={setActiveTab} />
    </div>

    <SignalCategoryStrip stats={stats} apps={apps} />
    <AttentionPanel rows={attention} setSelected={setSelected} setActiveTab={setActiveTab} />
    <div className="grid gap-5 xl:grid-cols-2">
      <Queue title="Officer Pending Review Queue" rows={officerQueue} setSelected={setSelected} setActiveTab={setActiveTab} />
      <Queue title="Airmen/Airwomen Pending Review Queue" rows={airmenQueue} setSelected={setSelected} setActiveTab={setActiveTab} />
    </div>
  </div>;
}


function PMGCommandHero({ stats, apps, stageCounts, setActiveTab }: any) {
  const ready = stageCounts.certificateReady || 0;
  const attention = apps.filter((a: AppRecord) => a.requiresAttention || a.ageStatus === 'critical').length;
  const applicantReview = apps.filter((a: AppRecord) => String(a.certificateApplicantReviewStatus || a.applicantCertificateStatus || '').toLowerCase().includes('pending')).length;
  const nextAction = ready ? 'Generate or release certificate-ready cases' : attention ? 'Open attention queue and move stuck files' : 'Review new applications and Form 9B queue';
  return <section className="command-hero rounded-[2rem] p-6 text-white shadow-2xl">
    <div className="grid gap-6 xl:grid-cols-[1.4fr_.9fr] xl:items-center">
      <div>
        <p className="text-xs font-black uppercase tracking-[0.28em] text-sky-100">051 PMG Command Workspace</p>
        <h3 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Clear dashboard</h3>
        <p className="mt-3 max-w-3xl text-sm font-semibold leading-6 text-sky-50/90"></p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button onClick={()=>setActiveTab('review')} className="command-hero-btn bg-white text-slate-950">Open PMG Review</button>
          <button onClick={()=>setActiveTab('certificates')} className="command-hero-btn bg-amber-400 text-slate-950">Certificate Desk</button>
          <button onClick={()=>setActiveTab('queries')} className="command-hero-btn bg-slate-950/30 text-white ring-1 ring-white/20">Query Inbox</button>
        </div>
      </div>
      <div className="rounded-[1.6rem] border border-white/15 bg-white/10 p-5 backdrop-blur">
        <p className="text-xs font-black uppercase tracking-widest text-sky-100">Recommended next action</p>
        <p className="mt-2 text-xl font-black">{nextAction}</p>
        <div className="mt-5 grid grid-cols-3 gap-3 text-center">
          <CommandMini label="Ready Certs" value={ready} />
          <CommandMini label="Applicant Review" value={applicantReview} />
          <CommandMini label="Attention" value={attention} />
        </div>
      </div>
    </div>
  </section>;
}
function CommandMini({ label, value }: any) { return <div className="rounded-2xl bg-white/12 p-3"><p className="text-2xl font-black">{value}</p><p className="mt-1 text-[.68rem] font-black uppercase tracking-wider text-sky-100">{label}</p></div>; }

function ProcessHealthBoard({ stageCounts, apps, setActiveTab }: any) {
  const total = Math.max(1, apps.length || 0);
  const rows = [
    ['PMG Review', stageCounts.pmgReview, 'review'],
    ['Form 9B', stageCounts.form9b, 'form9b'],
    ['PAG Independent Desk', stageCounts.pag, 'clearance'],
    ['PIG Independent Desk', stageCounts.pig, 'clearance'],
    ['Certificate Desk', stageCounts.certificateReady, 'certificates'],
  ];
  return <div className="world-card xl:col-span-1"><div className="flex items-center justify-between gap-3"><div><h3 className="world-card-title">Workflow Health Board</h3><p className="text-xs font-bold text-slate-500">Live queue pressure by stage</p></div><StatusPill value="Live" /></div><div className="mt-5 space-y-4">{rows.map(([label, value, tab]: any) => <button key={label} onClick={()=>setActiveTab(tab)} className="stage-meter-row"><span className="min-w-0 flex-1"><b>{label}</b><em>{value} case{Number(value) === 1 ? '' : 's'}</em></span><span className="stage-meter"><i style={{width: `${Math.min(100, (Number(value)/total)*100)}%`}} /></span></button>)}</div><div className="mt-5 rounded-2xl bg-slate-50 p-3 text-xs font-bold text-slate-600">Independent PMG, PAG and PIG queues.</div></div>;
}

function WorldKpi({ icon, label, value, hint, tone = 'blue', trend = 'up', onClick }: any) {
  return <button onClick={onClick} className="world-kpi group text-left">
    <div className={`world-kpi-icon world-kpi-${tone}`}>{icon}</div>
    <div className="min-w-0 flex-1"><p className="text-xs font-black text-slate-500">{label}</p><p className="mt-1 text-3xl font-black text-slate-950">{value}</p><p className="text-xs font-bold text-slate-500">{hint}</p><MiniSpark trend={trend}/><p className="mt-3 text-sm font-black text-blue-700 group-hover:underline">View details →</p></div>
  </button>;
}

function MiniSpark({ trend }: any) {
  const points:any = trend === 'down' ? [16,22,18,24,15,21,19] : trend === 'wave' ? [18,13,17,12,18,14,21] : [9,14,12,18,15,20,27];
  return <div className="mt-3 flex h-7 items-end gap-1">{points.map((h:number, i:number)=><span key={i} style={{height: h}} className="w-full rounded-full bg-blue-100 group-hover:bg-blue-200" />)}</div>;
}

function WorldChart({ title }: any) {
  const vals = [34,48,39,52,57,46,55];
  const amber = [18,23,19,27,29,21,31];
  const green = [8,13,10,15,12,11,18];
  return <div className="world-card xl:col-span-1"><div className="flex items-center justify-between"><h3 className="world-card-title">{title}</h3><select className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-black"><option>Last 7 Days</option><option>This Month</option></select></div><div className="mt-4 flex flex-wrap gap-4 text-xs font-bold text-slate-500"><span className="legend blue">Received</span><span className="legend amber">Under Review</span><span className="legend green">Approved</span></div><div className="chart-grid mt-6"><ChartLine values={vals} color="blue"/><ChartLine values={amber} color="amber"/><ChartLine values={green} color="green"/></div><div className="mt-3 grid grid-cols-7 text-center text-xs font-bold text-slate-400"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div></div>;
}
function ChartLine({ values, color }: any) { return <div className={`chart-line chart-${color}`}>{values.map((v:number,i:number)=><span key={i} style={{height: `${v}%`}} />)}</div>; }
function StatusDonut({ total, pending, completed, returned }: any) {
  return <div className="world-card"><h3 className="world-card-title">Applications by Status</h3><div className="mt-5 flex items-center gap-6"><div className="donut"><div><b>{total}</b><span>Total</span></div></div><div className="space-y-3 text-sm font-bold"><p><span className="dot bg-blue-600"/> Under Review <b>{pending}</b></p><p><span className="dot bg-amber-500"/> Pending Docs <b>{Math.max(0, pending-returned)}</b></p><p><span className="dot bg-emerald-500"/> Approved <b>{completed}</b></p><p><span className="dot bg-red-500"/> Returned <b>{returned}</b></p></div></div><button className="mt-6 text-sm font-black text-blue-700">View full report →</button></div>;
}
function RecentActivitiesPanel({ apps, setSelected, setActiveTab }: any) {
  const rows = apps.slice(0,5);
  return <div className="world-card"><div className="flex items-center justify-between"><h3 className="world-card-title">Recent Activities</h3><button onClick={()=>setActiveTab('notifications')} className="text-xs font-black text-blue-700">View all</button></div><div className="mt-4 space-y-3">{rows.length ? rows.map((a:any,i:number)=><button key={a.id || i} onClick={()=>{setSelected(a);setActiveTab('review')}} className="activity-row"><span className={`activity-icon ${i%4===0?'bg-purple-100 text-purple-700':i%4===1?'bg-emerald-100 text-emerald-700':i%4===2?'bg-blue-100 text-blue-700':'bg-red-100 text-red-700'}`}>{i%3===0?<Mail className="h-4 w-4"/>:<FileText className="h-4 w-4"/>}</span><span className="min-w-0 flex-1"><b>{a.fullName || 'Applicant file'}</b><small>{a.status || a.pmgStatus || 'Submitted for review'}</small></span><em>{i+1}h</em></button>) : <p className="rounded-2xl bg-slate-50 p-4 text-sm font-semibold text-slate-500">No activity yet.</p>}</div></div>;
}
function RecentApplicationsTable({ apps, setSelected, setActiveTab }: any) {
  return <div className="world-card"><div className="flex items-center justify-between"><h3 className="world-card-title">Recent Applications</h3><button onClick={()=>setActiveTab('review')} className="text-xs font-black text-blue-700">View all</button></div><div className="mt-4 overflow-x-auto"><table className="modern-table"><thead><tr><th>#</th><th>Applicant Name</th><th>Service No.</th><th>Rank</th><th>Category</th><th>Status</th><th>Action</th></tr></thead><tbody>{apps.length ? apps.map((a:any,i:number)=><tr key={a.id}><td>{i+1}</td><td className="font-black">{a.fullName || 'Unnamed'}</td><td>{a.serviceNo || '—'}</td><td>{a.rank || '—'}</td><td>{appCategory(a)}</td><td><StatusPill value={a.status || a.pmgStatus}/></td><td><button onClick={()=>{setSelected(a);setActiveTab('review')}} className="rounded-xl bg-slate-100 p-2 text-slate-700"><Eye className="h-4 w-4"/></button></td></tr>) : <tr><td colSpan={7}>No applications yet.</td></tr>}</tbody></table></div></div>;
}
function QuickActions({ setActiveTab }: any) {
  const items = [['signal','Add Retirement Signal',<UsersRound className="h-6 w-6 text-blue-600"/>],['review','View Applications',<ClipboardEdit className="h-6 w-6 text-emerald-600"/>],['certificates','Digital Service Certificate',<Award className="h-6 w-6 text-purple-600"/>],['bulk','Bulk Room',<FolderOpen className="h-6 w-6 text-amber-600"/>],['reports','Generate Report',<BarChart3 className="h-6 w-6 text-cyan-600"/>],['settings','System Settings',<Settings className="h-6 w-6 text-slate-600"/>]];
  return <div className="world-card"><h3 className="world-card-title">Quick Actions</h3><div className="mt-4 grid grid-cols-2 gap-3">{items.map(([id,label,icon]:any)=><button key={id} onClick={()=>setActiveTab(id)} className="quick-tile">{icon}<span>{label}</span></button>)}</div></div>;
}
function SignalCategoryStrip({ stats, apps }: any) {
  const officers = stats.officers?.total || apps.filter((a:any)=>appCategory(a)==='Officer').length;
  const airmen = stats.airmen?.total || apps.filter((a:any)=>appCategory(a)==='Airman/Airwoman').length;
  const total = Math.max(1, stats.signalTotal || apps.length);
  const items = [['Officers', officers, 'blue'], ['Airmen/Airwomen', airmen, 'green']];
  return <div className="world-card"><div className="flex items-center justify-between"><h3 className="world-card-title">Retirement Signal by Category</h3><button className="text-xs font-black text-blue-700">View report</button></div><div className="mt-5 grid gap-3 md:grid-cols-2">{items.map(([label,value,tone]:any)=><div key={label} className="category-meter"><p className="text-xs font-black text-slate-500">{label}</p><p className="mt-1 text-2xl font-black">{value}</p><div className="mt-2 h-2 rounded-full bg-slate-100"><span className={`block h-2 rounded-full meter-${tone}`} style={{width:`${Math.min(100, (Number(value)/total)*100)}%`}} /></div></div>)}</div></div>;
}

function AttentionPanel({ rows, setSelected, setActiveTab }: any) {
  return <div className="rounded-[2rem] border border-amber-200 bg-gradient-to-r from-amber-50 to-red-50 p-6 shadow-xl">
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div><p className="text-xs font-black uppercase tracking-widest text-red-700">Attention Required</p><h3 className="text-2xl font-black text-slate-950">Cases that need PMG movement</h3><p className="text-sm text-slate-600">Shows stuck cases, PAG/PIG delays, rejected files, and records with no recent action.</p></div>
      <button onClick={()=>setActiveTab('review')} className="rounded-2xl bg-red-700 px-5 py-3 font-black text-white">Open Review Queue</button>
    </div>
    <div className="mt-5 grid gap-3 xl:grid-cols-3">
      {rows.length ? rows.slice(0,9).map((a: AppRecord) => <button key={a.id} onClick={() => { setSelected(a); setActiveTab('review'); }} className="rounded-2xl bg-white p-4 text-left shadow-sm hover:bg-amber-50">
        <div className="flex items-start justify-between gap-3"><div><p className="font-black">{a.fullName || 'Unnamed applicant'}</p><p className="text-sm text-slate-600">{a.serviceNo || 'No svc no'} • {a.currentStage || 'Stage'}</p></div><AgeBadge a={a}/></div>
        <p className="mt-2 text-sm font-semibold text-red-700">{a.attentionReason || 'Requires PMG attention'}</p>
      </button>) : <p className="rounded-2xl bg-white p-5 text-slate-600 xl:col-span-3">No attention item at the moment.</p>}
    </div>
  </div>;
}

function CategoryPanel({ title, data, tone }: any) {
  return <div className={`rounded-[2rem] bg-gradient-to-r ${tone} p-6 text-white shadow-xl`}>
    <h3 className="text-2xl font-black">{title}</h3>
    <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
      <Mini label="Total" value={data.total} />
      <Mini label="Pending" value={data.pending} />
      <Mini label="Discrepancies" value={data.discrepancies} />
      <Mini label="Form 9B Approved" value={data.approved} />
    </div>
  </div>;
}

function Mini({ label, value }: any) { return <div className="rounded-2xl bg-white/15 p-4"><p className="text-xs font-black uppercase text-sky-100">{label}</p><p className="mt-1 text-3xl font-black">{value}</p></div>; }
function CommandCard({ label, value, hint }: any) { return <div className="rounded-[1.5rem] bg-white p-5 shadow-xl"><p className="text-xs font-black uppercase tracking-widest text-sky-700">{label}</p><p className="mt-1 text-3xl font-black text-slate-950">{value}</p><p className="mt-1 text-sm text-slate-500">{hint}</p></div>; }

function Queue({ title, rows, setSelected, setActiveTab }: any) {
  return <div className="rounded-[2rem] bg-white p-6 shadow-xl">
    <h3 className="text-xl font-black">{title}</h3>
    <div className="mt-4 space-y-3">{rows.length ? rows.map((a: AppRecord) => <button key={a.id} onClick={() => { setSelected(a); setActiveTab('review'); }} className="w-full rounded-2xl bg-sky-50 p-4 text-left hover:bg-sky-100">
      <p className="font-black">{a.fullName || 'Unnamed applicant'} <span className="text-sm font-bold text-sky-700">({a.serviceNo || 'No svc no'})</span></p>
      <p className="text-sm text-slate-600">{a.rank || 'Rank'} • {a.lastUnit || 'Unit'} • PMG: {a.pmgStatus || 'Pending'}</p><div className="mt-2"><AgeBadge a={a}/></div>
    </button>) : <p className="rounded-2xl bg-slate-50 p-4 text-slate-500">No pending item.</p>}</div>
  </div>;
}

function ReviewWorkspace({ applicationView = 'active', setApplicationView = () => {}, allApps = [], appMeta = {}, category, setCategory, queue, setQueue, q, setQ, apps, selected, setSelected, run, note, setNote, setError }: any) {
  const rejectSelected = () => {
    const reason = String(note || '').trim();
    if (!reason) {
      setError('Rejection reason is required. Type the reason in the review note box before rejecting.');
      return;
    }
    return run(() => staffApi.rejectApplication(selected.id, reason));
  };
  const selectedLocked = selected ? isLockedApplication(selected) : false;
  return <div className="mt-6 space-y-5">
    <ApplicationViewHeader view={applicationView} setView={setApplicationView} apps={allApps} appMeta={appMeta} />
    <div className="grid gap-6 2xl:grid-cols-[360px_minmax(0,1fr)]">
    <ApplicantFilter applicationView={applicationView} category={category} setCategory={setCategory} queue={queue} setQueue={setQueue} q={q} setQ={setQ} apps={apps} selected={selected} setSelected={setSelected} />
    <div className="space-y-6">
      {selected ? <>
        <ApplicantCard a={selected} />
        <ComparisonTable a={selected} />
        <div className="rounded-[2rem] bg-white p-6 shadow-xl">
          <h3 className="text-xl font-black">{selectedLocked ? 'Locked Application' : 'PMG Decision'}</h3>
          {selectedLocked ? <LockedCaseNotice a={selected} /> : <>
          <textarea value={note} onChange={(e)=>setNote(e.target.value)} placeholder="Query message or review note" className="form-input mt-4 min-h-28" />
          <DocumentUpload selected={selected} run={run} />
          <div className="mt-4 grid gap-3 md:grid-cols-4">
            <Link className="staff-btn bg-slate-800" to={`/admin/pmg/review/${selected.id}`}><ClipboardEdit className="h-5 w-5"/> Full Review/Edit</Link>
            <StateButton done={isForm9BGenerated(selected)} activeText="Generate Form 9B" doneText="Form 9B Generated" onClick={() => run(() => staffApi.generateForm9B(selected.id, {}))} icon={<FileText className="h-5 w-5"/>} />
            <StateButton done={isForm9BReleased(selected)} activeText="Release Form 9B" doneText="Form 9B Released" onClick={() => run(() => staffApi.approveForm9B(selected.id, note))} icon={<CheckCircle2 className="h-5 w-5"/>} activeClass="status-action" />
            <button disabled={selected.form9bLocked} className="staff-btn bg-emerald-700 disabled:opacity-50" onClick={() => run(() => staffApi.finalizeForm9B(selected.id, note))}><ShieldCheck className="h-5 w-5"/> {selected.form9bLocked ? 'Final Locked' : 'Final Lock 9B'}</button>
            <button className="staff-btn bg-amber-600" onClick={() => run(() => staffApi.returnQuery(selected.id, note))}><AlertTriangle className="h-5 w-5"/> Return Query</button>
            <button className="staff-btn bg-red-700" onClick={rejectSelected}><AlertTriangle className="h-5 w-5"/> Reject</button>
            <button className="staff-btn bg-purple-700" onClick={() => run(() => staffApi.recallForm9B(selected.id, note))}><FileText className="h-5 w-5"/> Recall 9B</button>
          </div></>}
        </div>
      </> : <Empty />}
    </div>
    </div>
  </div>;
}

function ApplicantFilter({ applicationView = 'active', category, setCategory, queue = 'all', setQueue = () => {}, q, setQ, apps, selected, setSelected }: any) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  useEffect(() => { setPage(1); }, [applicationView, category, queue, q, apps.length]);
  const total = apps.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, pages);
  const start = (currentPage - 1) * pageSize;
  const visibleApps = apps.slice(start, start + pageSize);
  return <aside className="rounded-[2rem] bg-white p-5 shadow-xl">
    <div className="flex items-center gap-2 rounded-2xl bg-sky-50 px-4 py-3"><Search className="h-5 w-5 text-sky-700"/><input value={q} onChange={(e)=>setQ(e.target.value)} className="w-full bg-transparent outline-none" placeholder="Search all loaded applicants by name, service no, rank, unit" /></div>
    <div className="mt-3 rounded-2xl bg-slate-50 p-3 text-xs font-black text-slate-700">Showing {total ? start + 1 : 0}-{Math.min(start + pageSize, total)} of {total.toLocaleString()} matching applications. Use search/filter to jump across all records.</div>
    <div className="dashboard-chip-wrap mt-4 text-sm font-black">
      {(['all','Officer','Airman/Airwoman'] as CategoryFilter[]).map((c) => <button key={c} onClick={()=>setCategory(c)} className={`dashboard-chip rounded-xl px-4 py-2 ${category===c?'bg-sky-800 text-white':'bg-sky-50 text-sky-900'}`}>{c==='all'?'All':c}</button>)}
    </div>
    <div className="dashboard-chip-wrap mt-4 text-xs font-black">
      {[['all','All'],['new','New'],['discrepancy','Discrepancy'],['form9b','Form 9B'],['applicant_query','Applicant Query'],['clearance','Clearance'],['completed','Completed'],['attention','Attention'],['aging','Aging'],['stuck','Stuck']].map(([id,label]) => <button key={id} onClick={()=>setQueue(id)} className={`dashboard-chip rounded-xl px-4 py-2 ${queue===id?'bg-blue-900 text-white':'bg-blue-50 text-blue-900'}`}>{label}</button>)}
    </div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <select className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-black" value={pageSize} onChange={(e)=>{setPageSize(Number(e.target.value)); setPage(1);}}><option value={25}>25 per page</option><option value={50}>50 per page</option><option value={100}>100 per page</option><option value={250}>250 per page</option></select>
      <div className="flex items-center gap-2"><button className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-black disabled:opacity-40" disabled={currentPage <= 1} onClick={()=>setPage((p)=>Math.max(1, p-1))}>Prev</button><span className="text-xs font-black text-slate-600">Page {currentPage} / {pages}</span><button className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-black disabled:opacity-40" disabled={currentPage >= pages} onClick={()=>setPage((p)=>Math.min(pages, p+1))}>Next</button></div>
    </div>
    <div className="case-list-scroll mt-5 max-h-[650px] space-y-3 overflow-auto pr-1">
      {visibleApps.map((a: AppRecord) => <button key={a.id} onClick={()=>setSelected(a)} className={`w-full rounded-2xl p-4 text-left ${selected?.id===a.id?'bg-sky-800 text-white':'bg-sky-50 hover:bg-sky-100'}`}>
        <p className="font-black">{a.fullName || 'Unnamed'}</p>
        <p className="text-sm">{appCategory(a)} • {a.rank || 'Rank'} • {a.serviceNo || 'Svc No'}</p>
        <p className="text-xs opacity-80">Form 9B: {a.form9bStatus || 'Pending'} • PMG: {a.pmgStatus || 'Pending'}</p>{isRejectedApplication(a) && <p className="mt-1 text-xs font-black text-red-700">Reason: {a.rejectionReason || 'No reason recorded'}</p>}<div className="mt-2"><AgeBadge a={a}/></div>
      </button>)}
      {!visibleApps.length && <p className="rounded-2xl bg-slate-50 p-4 text-sm font-bold text-slate-500">No application matches this filter.</p>}
    </div>
  </aside>;
}

function ApplicantCard({ a }: { a: AppRecord }) {
  return <div className="rounded-[2rem] bg-white p-6 shadow-xl">
    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
      <div>
        <p className="text-sm font-black uppercase tracking-widest text-sky-700">{appCategory(a)}</p>
        <h3 className="text-3xl font-black">{a.fullName || 'Unnamed applicant'}</h3>
        <p className="text-slate-600">{a.rank || 'Rank'} • {a.serviceNo || 'Service No'} • {a.lastUnit || 'Unit'}</p>
      </div>
      <div className="review-grid text-sm font-bold">
        <Badge label="Application" value={a.status} />
        <Badge label="PMG" value={a.pmgStatus} />
        <Badge label="Form 9B" value={a.form9bStatus} />
        <Badge label="Discrepancies" value={openDiscrepancies(a).length} />
        <Badge label="Certificate Pickup" value={a.certificateCollectionLocation || 'Not selected'} />
        <div className="col-span-2 md:col-span-4"><AgeBadge a={a}/></div>
      </div>
    </div>
    {String(a.status || '').toLowerCase().includes('reject') || String(a.pmgStatus || '').toLowerCase().includes('reject') ? <div className="mt-5 rounded-3xl border border-red-200 bg-red-50 p-4"><p className="text-sm font-black uppercase tracking-widest text-red-700">Rejected Application</p><p className="mt-2 font-bold text-red-950">Reason: {a.rejectionReason || a.pagQuery || 'No reason recorded'}</p><p className="mt-1 text-sm text-red-900">Rejected by {a.rejectedBy || 'PMG'} {a.rejectedAt ? `• ${new Date(a.rejectedAt).toLocaleString()}` : ''}</p></div> : null}
    <WorkflowTracker a={a} />
    <TimelinePanel a={a} />
    <DocumentPanel a={a} />
  </div>;
}

function WorkflowTracker({ a }: { a: AppRecord }) {
  const steps = [
    ['Submitted', !!a.submittedAt || !!a.id],
    ['PMG Review', !['Pending Review','Submitted',''].includes(String(a.pmgStatus || ''))],
    ['Form 9B', ['Applicant Approved','Final Approved'].includes(String(a.form9bStatus || '')) || !!a.form9bLocked],
    ['PAG Clearance', a.pagStatus === 'Cleared'],
    ['PIG Clearance', a.pigStatus === 'Cleared'],
    ['Certificate', String(a.digitalCertificate?.status || a.certificateStatus || '').toLowerCase().includes('generated') || String(a.status || '').toLowerCase().includes('certificate')],
    ['Completed', a.status === 'Completed' || !!a.archivedAt],
  ];
  return <div className="mt-6 rounded-3xl bg-slate-50 p-4"><div className="mb-3 flex items-center justify-between gap-3"><p className="text-sm font-black uppercase tracking-widest text-slate-600">Workflow Status Tracker</p><p className="text-xs font-black text-slate-400">Application → Certificate → Archive</p></div><div className="workflow-track-grid">{steps.map(([label, done]: any, i:number)=><div key={label} className={`workflow-track-step ${done?'workflow-track-done':'workflow-track-pending'}`}><span>{done ? '✓' : i + 1}</span><b>{label}</b></div>)}</div></div>;
}

function TimelinePanel({ a }: { a: AppRecord }) {
  const rows = (a.timeline || []).slice(-8).reverse();
  return <div className="mt-5 rounded-3xl bg-sky-50 p-4"><p className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-sky-800"><Clock3 className="h-4 w-4"/> Case Timeline</p><div className="mt-3 space-y-2">{rows.length ? rows.map((t:any, i:number)=><div key={i} className="rounded-2xl bg-white p-3 text-sm"><p className="font-black">{t.title}</p><p className="text-slate-600">{t.detail || '—'} • {t.time || ''}</p></div>) : <p className="text-sm text-slate-500">No timeline event yet.</p>}</div></div>;
}

function DocumentPanel({ a }: { a: AppRecord }) {
  const docs = a.documents || [];
  const [preview, setPreview] = useState<any>(null);
  const [previewError, setPreviewError] = useState('');
  async function openPreview(d:any) {
    try {
      setPreviewError('');
      const res = await staffApi.previewUpload(d.id);
      setPreview({ ...d, objectUrl: res.url, mimeType: res.mimeType || d.mimeType });
    } catch (e:any) { setPreviewError(e.message || 'Unable to preview file'); }
  }
  function closePreview() { if (preview?.objectUrl) URL.revokeObjectURL(preview.objectUrl); setPreview(null); }
  return <div className="mt-5 rounded-3xl bg-white/70 p-4 ring-1 ring-slate-100"><div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between"><p className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-slate-700"><UploadCloud className="h-4 w-4"/> Applicant Uploads / Verification Documents</p>{docs.length > 0 && <button className="rounded-xl bg-sky-900 px-3 py-2 text-xs font-black text-white" onClick={()=>staffApi.downloadApplicationUploadsZip(a.id, `${a.serviceNo || 'applicant'}_uploads.zip`)}>Download All as ZIP</button>}</div>{previewError && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{previewError}</p>}<div className="mt-3 grid gap-2">{docs.length ? docs.map((d:any)=><div key={d.id} className="rounded-2xl bg-slate-50 p-3 text-sm"><p className="font-black">{d.documentType} — {d.fileName || 'Attachment'}</p><p className="text-slate-600">Status: {d.status} {d.reviewNote ? `• ${d.reviewNote}` : ''}</p><div className="mt-2 flex flex-wrap gap-2"><button className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-black text-white" onClick={()=>openPreview(d)}>Preview</button><button className="rounded-xl bg-sky-900 px-3 py-2 text-xs font-black text-white" onClick={()=>staffApi.downloadUpload(d.id, d.fileName || 'document')}>Download</button></div></div>) : <p className="rounded-2xl bg-slate-50 p-3 text-sm text-slate-500">No upload/document added yet.</p>}</div><UploadPreviewModal preview={preview} closePreview={closePreview} /></div>;
}

function UploadPreviewModal({ preview, closePreview }: any) {
  if (!preview) return null;
  const mime = String(preview.mimeType || '').toLowerCase();
  const name = String(preview.fileName || '').toLowerCase();
  const isImage = mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/.test(name);
  const isPdf = mime === 'application/pdf' || name.endsWith('.pdf');
  const isText = mime.startsWith('text/') || name.endsWith('.txt');
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
    <div className="flex max-h-[92vh] w-full max-w-6xl flex-col rounded-[2rem] bg-white shadow-2xl">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row md:items-center md:justify-between">
        <div><p className="text-lg font-black text-slate-900">{preview.fileName || 'Applicant upload preview'}</p><p className="text-xs font-bold uppercase tracking-widest text-slate-500">{preview.documentType || 'Document'} • {preview.mimeType || 'Unknown type'}</p></div>
        <div className="flex gap-2"><button className="rounded-xl bg-sky-900 px-4 py-2 text-sm font-black text-white" onClick={()=>staffApi.downloadUpload(preview.id, preview.fileName || 'document')}>Download</button><button className="rounded-xl bg-slate-200 px-4 py-2 text-sm font-black text-slate-800" onClick={closePreview}>Close</button></div>
      </div>
      <div className="min-h-[520px] overflow-auto bg-slate-100 p-4">
        {isImage ? <img src={preview.objectUrl} className="mx-auto max-h-[72vh] max-w-full rounded-2xl bg-white object-contain shadow" /> : isPdf ? <iframe src={preview.objectUrl} title="Applicant upload preview" className="h-[72vh] w-full rounded-2xl bg-white" /> : isText ? <iframe src={preview.objectUrl} title="Applicant text preview" className="h-[72vh] w-full rounded-2xl bg-white" /> : <div className="rounded-2xl bg-white p-8 text-center"><p className="text-lg font-black text-slate-800">Preview is not available for this file type.</p><p className="mt-2 text-sm text-slate-600">Download the file to open it with the correct application.</p></div>}
      </div>
    </div>
  </div>;
}

function ComparisonTable({ a }: { a: AppRecord }) {
  const rows = comparisonRows(a);
  return <div className="rounded-[2rem] bg-white p-6 shadow-xl">
    <h3 className="text-xl font-black">Registry vs Applicant Comparison</h3>
    <div className="mt-4 overflow-x-auto"><table className="w-full border-collapse text-sm"><thead><tr><th className="tbl">Field</th><th className="tbl">PMG Registry</th><th className="tbl">Applicant</th><th className="tbl">Status</th></tr></thead><tbody>{rows.map((r) => <tr key={r.field}><td className="tbl font-bold">{r.field}</td><td className="tbl">{r.registry || '—'}</td><td className="tbl">{r.applicant || '—'}</td><td className={`tbl font-black ${r.status==='Mismatch'?'text-red-700':r.status==='Missing'?'text-amber-700':'text-emerald-700'}`}>{r.status}</td></tr>)}</tbody></table></div>
  </div>;
}


function isRejectedApplication(a: AppRecord){ return String(a.status || '').toLowerCase().startsWith('rejected') || String(a.pmgStatus || '').toLowerCase().includes('rejected'); }
function isCompletedApplication(a: AppRecord){
  const status = String(a.status || '').toLowerCase();
  const finalReady = !!a.archivedAt || String(a.pmgStatus || '') === 'Certificate Collection Instruction Sent' || a.finalCompletionReadiness?.ready === true;
  return status === 'archived' || (status === 'completed' && finalReady);
}
function isActiveApplication(a: AppRecord){ return !isRejectedApplication(a) && !isCompletedApplication(a); }
function isLockedApplication(a: AppRecord){ return isRejectedApplication(a) || isCompletedApplication(a); }

function ApplicationsDropdown({ activeTab, setActiveTab, applicationView, setApplicationView, apps, close }: any) {
  const counts = { active: apps.filter(isActiveApplication).length, rejected: apps.filter(isRejectedApplication).length, completed: apps.filter(isCompletedApplication).length };
  const [open, setOpen] = useState(true);
  const pick = (view: ApplicationView) => { setApplicationView(view); setActiveTab('review'); close(); };
  const baseActive = activeTab === 'review';
  return <div>
    <button onClick={()=>setOpen(!open)} className={`nav-item w-full ${baseActive ? 'nav-item-active' : ''}`}><span><ClipboardEdit className="h-5 w-5"/></span><span className="flex-1 text-left">Applications</span><span className="text-xs">{open ? '▲' : '▼'}</span></button>
    {open && <div className="mt-1 space-y-1 pl-7">
      <button onClick={()=>pick('active')} className={`nav-subitem ${baseActive && applicationView==='active' ? 'nav-subitem-active' : ''}`}>Active <b>{counts.active}</b></button>
      <button onClick={()=>pick('rejected')} className={`nav-subitem ${baseActive && applicationView==='rejected' ? 'nav-subitem-active' : ''}`}>Rejected <b>{counts.rejected}</b></button>
      <button onClick={()=>pick('completed')} className={`nav-subitem ${baseActive && applicationView==='completed' ? 'nav-subitem-active' : ''}`}>Completed <b>{counts.completed}</b></button>
    </div>}
  </div>;
}

function ApplicationViewHeader({ view, setView, apps, appMeta = {} }: any) {
  const meta:any = {
    active: ['Active Applications', 'Only cases still being processed are shown here.', 'bg-sky-50 text-sky-800 border-sky-200'],
    rejected: ['Rejected Applications', 'Rejected cases are locked and can only be viewed, downloaded, or audited.', 'bg-red-50 text-red-800 border-red-200'],
    completed: ['Completed Applications', 'Completed cases are finalized and separated from active work.', 'bg-emerald-50 text-emerald-800 border-emerald-200'],
  };
  const [title, subtitle, tone] = meta[view] || meta.active;
  return <div className={`rounded-[2rem] border p-5 shadow-sm ${tone}`}>
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div><p className="text-xs font-black uppercase tracking-widest opacity-70">Application Case View</p><h3 className="text-2xl font-black">{title}</h3><p className="mt-1 text-sm font-semibold opacity-80">{subtitle}</p><p className="mt-2 text-xs font-black opacity-75">Server total loaded: {(appMeta.total || apps.length).toLocaleString()} records</p></div>
      <div className="flex flex-wrap gap-2">{(['active','rejected','completed'] as ApplicationView[]).map(v => <button key={v} onClick={()=>setView(v)} className={`rounded-xl px-4 py-2 text-xs font-black ${view===v?'bg-slate-900 text-white':'bg-white/75 text-slate-700'}`}>{v[0].toUpperCase()+v.slice(1)} ({apps.filter(v==='active'?isActiveApplication:v==='rejected'?isRejectedApplication:isCompletedApplication).length})</button>)}</div>
    </div>
  </div>;
}

function LockedCaseNotice({ a }: { a: AppRecord }) {
  const rejected = isRejectedApplication(a);
  return <div className={`mt-4 rounded-3xl border p-5 ${rejected ? 'border-red-200 bg-red-50 text-red-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}>
    <p className="text-sm font-black uppercase tracking-widest">{rejected ? 'Rejected Case Locked' : 'Completed Case Locked'}</p>
    <p className="mt-2 font-bold">{rejected ? 'No further processing can be performed on this application. It has been moved out of the active queue.' : 'This application is completed/finalized. It is view-only except document download/export.'}</p>
    {rejected && <p className="mt-2 text-sm font-semibold"><b>Reason:</b> {a.rejectionReason || 'No reason recorded'} {a.rejectedAt ? `• ${new Date(a.rejectedAt).toLocaleString()}` : ''}</p>}
  </div>;
}

function NavGroup({ title, items, activeTab, setActiveTab, close }: any) {
  return <div><p className="mb-2 px-2 text-[11px] font-black uppercase tracking-widest text-sky-200/75">{title}</p><div className="space-y-1.5">{items.map(([id,label,icon]:any)=><button key={id} onClick={()=>{setActiveTab(id); close();}} className={`nav-item ${activeTab===id ? 'nav-item-active' : ''}`}><span>{icon}</span><span>{label}</span></button>)}</div></div>;
}

function CertificateNotificationCenter({ apps, run }: any) {
  const eligible = apps.filter((a:any) => a?.certificateEligibility?.eligible || a?.operationalWorkflow?.currentKey === 'certificate_workspace' || a?.digitalCertificate);
  const [selectedId, setSelectedId] = useState<number | ''>(eligible[0]?.id || '');
  const selected = eligible.find((a:any)=>a.id === Number(selectedId)) || eligible[0];
  const certificateStatus = selected?.digitalCertificate?.status || 'Not generated';
  const certificateHasQuery = certificateStatus === 'Applicant Query';
  const certificateWizardSteps = [
    { title: '1. Eligibility', ok: Boolean(selected?.certificateEligibility?.eligible || selected?.digitalCertificate), text: selected?.certificateEligibility?.eligible ? 'Workflow prerequisites satisfied.' : 'Resolve listed prerequisites before generation.' },
    { title: '2. Identity', ok: Boolean(selected), text: 'Confirm rank, state, LGA, unit and certificate identity fields.' },
    { title: '3. Signature', ok: Boolean(selected && certificateStatus !== 'Not generated'), text: 'Capture PMG commander signature and preview certificate booklet.' },
    { title: '4. Applicant Review', ok: ['Pending Applicant Review','Applicant Reviewed','Applicant Query'].includes(certificateStatus), text: certificateHasQuery ? 'Applicant query requires correction and re-release.' : 'Release generated booklet for applicant approval/query.' },
    { title: '5. Collection', ok: certificateStatus === 'Applicant Reviewed', text: 'Send collection instruction only after applicant approval.' },
  ];
  const [message, setMessage] = useState('');
  const [certData, setCertData] = useState<any>({
    rank: '', stateOfOrigin: '', lgaOfOrigin: '', lastUnit: '',
    postingsAppointments: '', transfers: '', coursesAttended: '', campaignsMedals: '', academicQualifications: '', professionalMemberships: '',
    typeOfExit: 'Retirement', authorityOfExit: '', yearsWithColours: '', ageOnExit: '',
    pmgCommanderRank: '', pmgCommanderSignature: '', pmgCommanderDate: '', authOfficerRank: '', authOfficerName: '', authOfficerUnit: '051 PMG - IKEJA', authOfficerAppointment: '', authOfficerSignature: '', authOfficerDate: ''
  });
  useEffect(() => {
    if (selected) {
      setMessage(`Dear ${selected.fullName || 'Applicant'}, your retirement certificate is now available for collection at ${selected.certificateCollectionLocation || 'your selected NAF collection point'}. Please report with valid identification and any required clearance documents.`);
    }
  }, [selected?.id]);
  const updateCert = (k:string, v:string) => setCertData((c:any)=>({...c,[k]:v}));
  const selectedCategory = appCategory(selected || {});
  const certificateRankOptions = selectedCategory === 'Officer' ? OFFICER_RANKS : selectedCategory === 'Airman/Airwoman' ? AIRMEN_RANKS : ALL_NAF_RANKS;
  const certificateState = certData.stateOfOrigin || selected?.stateOfOrigin || '';
  const certificateLgaOptions = LGAS_BY_STATE[certificateState] || [];
  const setCertificateState = (v:string) => setCertData((c:any)=>({...c,stateOfOrigin:v,lgaOfOrigin:''}));
  const parseTransfers = () => String(certData.transfers || '').split('\n').map((line:string)=>line.trim()).filter(Boolean).map((line:string) => {
    const [unit='', from='', to='', years='', days=''] = line.split('|').map(x=>x.trim());
    return { unit, from, to, years, days };
  });
  const certificatePayload = () => ({ certificateCollectionLocation: selected?.certificateCollectionLocation, certificateData: { ...certData, transfers: parseTransfers() } });
  const previewDraft = () => {
    if (!selected) throw new Error('Select an applicant first');
    const token = localStorage.getItem('nafStaffToken') || '';
    const form = document.createElement('form');
    form.method = 'POST';
    form.target = '_blank';
    form.action = staffApi.digitalCertificateDraftPreviewUrl(selected.id);
    const input = document.createElement('input');
    input.type = 'hidden'; input.name = 'payload'; input.value = JSON.stringify(certificatePayload());
    form.appendChild(input);
    document.body.appendChild(form);
    // Fallback to fetch because browsers cannot attach Bearer token to form posts.
    fetch(form.action, { method: 'POST', headers: { 'Content-Type':'application/json', Authorization:`Bearer ${token}` }, body: JSON.stringify(certificatePayload()) }).then(async r => {
      if (!r.ok) throw new Error(await r.text());
      const html = await r.text(); const w = window.open('', '_blank'); if (w) { w.document.write(html); w.document.close(); }
    }).catch((e:any)=>alert(e.message || 'Unable to preview certificate'));
    document.body.removeChild(form);
  };
  const generateBooklet = () => {
    if (!selected) throw new Error('Select an applicant first');
    return run(() => staffApi.generateDigitalCertificate(selected.id, certificatePayload()));
  };
  const sendNow = () => {
    if (!selected) throw new Error('Select an applicant first');
    return run(() => staffApi.sendCertificateNotification(selected.id, { message, pickupLocation: selected.certificateCollectionLocation }));
  };
  return <div className="certificate-workspace mt-6 grid gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]">
    <div className="space-y-5 min-w-0">
      <div className="world-card">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between"><div><p className="text-xs font-black uppercase tracking-widest text-purple-700">051 PMG Certificate Desk</p><h3 className="text-2xl font-black">Digital Service Certificate Booklet</h3><p className="mt-1 text-sm font-semibold text-slate-500">Guided certificate workflow: confirm eligibility, verify identity, capture commander signature, preview, generate for applicant approval/query, then send collection instruction after approval.</p></div><span className="rounded-full bg-purple-100 px-4 py-2 text-sm font-black text-purple-800">{eligible.length} selectable</span></div>
        <div className="mt-5 grid gap-3 md:grid-cols-5">{certificateWizardSteps.map((step:any)=><div key={step.title} className={`rounded-2xl border p-3 ${step.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-slate-50 text-slate-600'}`}><p className="text-xs font-black uppercase tracking-wide">{step.title}</p><p className="mt-1 text-xs font-bold leading-relaxed">{step.text}</p></div>)}</div>
        {certificateHasQuery && <div className="mt-4 rounded-3xl border border-amber-200 bg-amber-50 p-4 font-bold text-amber-900"><p className="font-black">Applicant certificate query is pending correction.</p><p className="mt-1 text-sm">Correct the certificate fields, preview the booklet, then generate again to re-release it for applicant review.</p></div>}
        <div className="mt-5 overflow-x-auto"><table className="modern-table"><thead><tr><th>Applicant</th><th>Service No.</th><th>Rank</th><th>Pickup Location</th><th>Certificate</th><th>Action</th></tr></thead><tbody>{eligible.length ? eligible.map((a:any)=><tr key={a.id}><td data-label="Applicant" className="font-black">{a.fullName || 'Unnamed'}</td><td data-label="Service No.">{a.serviceNo || '—'}</td><td data-label="Rank">{a.rank || '—'}</td><td data-label="Pickup Location">{a.certificateCollectionLocation || 'Not selected'}</td><td data-label="Certificate"><StatusPill value={a.digitalCertificate?.status || a.operationalWorkflow?.currentStage || 'Not generated'}/></td><td data-label="Action"><button onClick={()=>setSelectedId(a.id)} className="rounded-xl bg-purple-700 px-3 py-2 text-xs font-black text-white">Select</button></td></tr>) : <tr><td colSpan={6} className="py-8 text-center font-semibold text-slate-500">No certificate-ready applicant yet.</td></tr>}</tbody></table></div>
      </div>
      <div className="world-card">
        <h3 className="world-card-title">051 PMG Certificate Inputs</h3>
        <p className="mt-1 text-sm font-semibold text-slate-500">Use one item per line. For Service With The Colours, use: Unit | From | To | Years | Days</p>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <label><span className="text-xs font-black uppercase tracking-widest text-slate-500">Postings and Appointments</span><textarea className="form-input mt-1 min-h-32" value={certData.postingsAppointments} onChange={(e)=>updateCert('postingsAppointments',e.target.value)} placeholder={'Operations Officer at NAF Base Kaduna\nAdministrative Officer at HQ NAF Abuja'} /></label>
          <label><span className="text-xs font-black uppercase tracking-widest text-slate-500">Service With The Colours / Transfers</span><textarea className="form-input mt-1 min-h-32" value={certData.transfers} onChange={(e)=>updateCert('transfers',e.target.value)} placeholder={'NAF Base Kaduna | 2010 | 2015 | 5 | 1825\nHQ NAF Abuja | 2015 | 2026 | 11 | 4015'} /></label>
          <label><span className="text-xs font-black uppercase tracking-widest text-slate-500">Courses Attended</span><textarea className="form-input mt-1 min-h-28" value={certData.coursesAttended} onChange={(e)=>updateCert('coursesAttended',e.target.value)} /></label>
          <label><span className="text-xs font-black uppercase tracking-widest text-slate-500">Campaigns / Medals</span><textarea className="form-input mt-1 min-h-28" value={certData.campaignsMedals} onChange={(e)=>updateCert('campaignsMedals',e.target.value)} /></label>
          <label><span className="text-xs font-black uppercase tracking-widest text-slate-500">Academic Qualifications</span><textarea className="form-input mt-1 min-h-28" value={certData.academicQualifications} onChange={(e)=>updateCert('academicQualifications',e.target.value)} /></label>
          <label><span className="text-xs font-black uppercase tracking-widest text-slate-500">Professional Memberships</span><textarea className="form-input mt-1 min-h-28" value={certData.professionalMemberships} onChange={(e)=>updateCert('professionalMemberships',e.target.value)} /></label>
        </div>
        <div className="mt-5 rounded-3xl bg-slate-50 p-4"><h4 className="font-black">Certificate Identity Confirmation</h4><p className="mt-1 text-xs font-bold text-slate-500">These values default from the applicant record. Change them here only when PMG is correcting the certificate draft.</p><div className="mt-3 grid gap-4 md:grid-cols-4"><SelectSmall label="Rank" value={certData.rank || selected?.rank || ''} onChange={(v:string)=>updateCert('rank',v)} options={certificateRankOptions} placeholder="Select rank" /><SelectSmall label="State of Origin" value={certificateState} onChange={setCertificateState} options={NIGERIAN_STATES} placeholder="Select state" /><SelectSmall label="Local Govt Area" value={certData.lgaOfOrigin || selected?.lgaOfOrigin || ''} onChange={(v:string)=>updateCert('lgaOfOrigin',v)} options={certificateLgaOptions} placeholder={certificateState ? 'Select LGA' : 'Select state first'} /><SelectSmall label="Last Unit" value={certData.lastUnit || selected?.lastUnit || ''} onChange={(v:string)=>updateCert('lastUnit',v)} options={NAF_UNITS} placeholder="Select unit" /></div></div>
        <div className="mt-5 grid gap-4 md:grid-cols-3"><SelectSmall label="Type of Exit" value={certData.typeOfExit} onChange={(v:string)=>updateCert('typeOfExit',v)} options={['Retirement','Discharge','Resignation','Medical Board','Transfer of Service','Dismissal','Death in Service']} placeholder="Select exit type" /><FieldSmall label="Authority of Exit" value={certData.authorityOfExit} onChange={(v:string)=>updateCert('authorityOfExit',v)} /><FieldSmall label="Years With Colours" value={certData.yearsWithColours} onChange={(v:string)=>updateCert('yearsWithColours',v)} /><FieldSmall label="Age on Exit" value={certData.ageOnExit} onChange={(v:string)=>updateCert('ageOnExit',v)} /></div><div className="mt-5 rounded-3xl border border-emerald-100 bg-emerald-50 p-4"><p className="text-sm font-black uppercase tracking-wide text-emerald-800">Certifying Officer Auto-Applied</p><p className="mt-2 text-sm font-semibold text-slate-700">The active Certifying Officer profile will be used automatically.</p><button className="staff-btn bg-emerald-700 mt-3" onClick={()=>alert('Open the Certifying Officer tab from the left menu to view or update the saved officer profile.')} type="button">Certifying Officer Managed Centrally</button></div>
        <div className="mt-5 rounded-3xl border border-purple-100 bg-purple-50 p-4 text-sm font-bold text-purple-900"><p className="font-black">Certificate sequence</p><p className="mt-1">1. Preview booklet → 2. Generate for applicant review → 3. Applicant reviews → 4. Send collection instruction.</p></div><div className="mt-5 flex flex-wrap gap-3"><button disabled={!selected} onClick={previewDraft} className="staff-btn bg-slate-800 disabled:opacity-50"><FileText className="h-5 w-5"/> Preview Certificate</button><button disabled={!selected} onClick={generateBooklet} className="staff-btn bg-sky-900 disabled:opacity-50"><FileText className="h-5 w-5"/> Generate / Re-release for Applicant Review</button></div>
      </div>
    </div>
    <aside className="world-card certificate-side-panel min-w-0 self-start 2xl:sticky 2xl:top-28">
      <div className="flex min-w-0 items-start gap-3"><span className="flex-shrink-0 rounded-2xl bg-purple-100 p-3 text-purple-700"><Mail className="h-6 w-6"/></span><div className="min-w-0"><h3 className="world-card-title break-words">Applicant Review & Collection Notice</h3><p className="text-xs font-bold leading-relaxed text-slate-500">Applicant review is required before collection notice.</p></div></div>
      <label className="mt-5 block"><span className="text-xs font-black uppercase tracking-widest text-slate-500">Applicant</span><select className="form-input mt-1" value={selectedId} onChange={(e)=>setSelectedId(Number(e.target.value))}>{eligible.map((a:any)=><option key={a.id} value={a.id}>{a.fullName || 'Unnamed'} — {a.serviceNo}</option>)}</select></label>
      {selected && <div className="mt-4 rounded-3xl bg-slate-50 p-4 text-sm font-semibold text-slate-600"><p><b>Applicant:</b> {selected.fullName || 'Unnamed applicant'}</p><p><b>Pickup:</b> {selected.certificateCollectionLocation || 'Not selected'}</p><p><b>Rank:</b> {selected.rank || '—'}</p><p><b>Service No:</b> {selected.serviceNo || '—'}</p><p><b>Certificate:</b> {selected.digitalCertificate?.certificateNumber || 'Not generated'}</p><p><b>Status:</b> {selected.digitalCertificate?.status || 'Pending generation'}</p>{selected.digitalCertificate?.certificateNumber && <button onClick={()=>run(()=>staffApi.openDigitalCertificatePreview(selected.id))} className="mt-3 inline-flex rounded-2xl bg-slate-900 px-4 py-2 font-black text-white">Open Generated Certificate</button>}<div className="mt-4 grid gap-2">{(selected.certificateEligibility?.checks || []).map((c:any)=><div key={c.key} className={`rounded-2xl px-3 py-2 text-xs font-black ${c.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{c.passed ? '✓' : '!'} {c.label}</div>)}</div></div>}
      <label className="mt-4 block"><span className="text-xs font-black uppercase tracking-widest text-slate-500">Collection Message</span><textarea className="form-input mt-1 min-h-40" value={message} onChange={(e)=>setMessage(e.target.value)} /></label>
      <button disabled={!selected} onClick={sendNow} className="staff-btn mt-4 bg-purple-700 disabled:opacity-50"><Mail className="h-5 w-5"/> Send Certificate Ready Notice</button>
    </aside>
  </div>;
}

function NotificationsPanel({ rows, apps, setSelected, setActiveTab }: any) {
  return <div className="mt-6 rounded-[2rem] bg-white p-6 shadow-xl">
    <h3 className="text-2xl font-black">Notification Centre</h3>
    <p className="mt-1 text-slate-600">Pending system actions for the signed-in role.</p>
    <div className="mt-5 grid gap-3">{rows.length ? rows.map((n:any, i:number) => <button key={i} onClick={() => { const a = apps.find((x:any)=>x.id===n.applicationId); if (a) { setSelected(a); setActiveTab('review'); } }} className="rounded-2xl border border-sky-100 bg-sky-50 p-4 text-left hover:bg-sky-100"><p className="font-black text-sky-950">{n.title}</p><p className="text-sm text-slate-700">{n.message}</p><p className="mt-1 text-xs font-bold text-slate-500">{n.createdAt || ''}</p></button>) : <p className="rounded-2xl bg-slate-50 p-5 text-slate-500">No current notification.</p>}</div>
  </div>;
}


function PMGUploadsPanel({ rows, apps, setSelected, setActiveTab, run }: any) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [preview, setPreview] = useState<any>(null);
  const [previewError, setPreviewError] = useState('');
  async function openPreview(d:any) {
    try {
      setPreviewError('');
      const res = await staffApi.previewUpload(d.id);
      setPreview({ ...d, objectUrl: res.url, mimeType: res.mimeType || d.mimeType });
    } catch (e:any) { setPreviewError(e.message || 'Unable to preview file'); }
  }
  function closePreview() { if (preview?.objectUrl) URL.revokeObjectURL(preview.objectUrl); setPreview(null); }
  const filtered = rows.filter((r:any) => {
    const text = `${r.applicantName || ''} ${r.serviceNo || ''} ${r.rank || ''} ${r.unit || ''} ${r.documentType || ''} ${r.fileName || ''} ${r.status || ''}`.toLowerCase();
    return (!q.trim() || text.includes(q.trim().toLowerCase())) && (!status || String(r.status || '').toLowerCase().includes(status.toLowerCase()));
  });
  const grouped = filtered.reduce((acc:any, r:any) => { const k = r.applicationId; (acc[k] ||= []).push(r); return acc; }, {});
  const size = (n:number) => n ? `${Math.max(1, Math.round(n / 1024))} KB` : '—';
  return <div className="mt-6 space-y-6">
    <div className="rounded-[2rem] bg-white p-6 shadow-xl">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div><h3 className="text-2xl font-black">PMG Applicant Uploads Control</h3><p className="mt-1 text-slate-600">PMG can preview, view, and download every applicant-uploaded document from one secure register. Direct file access is routed through protected backend endpoints.</p></div>
        <div className="rounded-2xl bg-sky-50 px-4 py-3 text-sm font-black text-sky-900">Total Uploads: {filtered.length}</div>
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-[2fr_1fr]">
        <div className="flex items-center gap-2 rounded-2xl bg-sky-50 px-4 py-3"><Search className="h-5 w-5 text-sky-700"/><input value={q} onChange={(e)=>setQ(e.target.value)} className="w-full bg-transparent outline-none" placeholder="Search applicant name, service number, file type, unit, filename" /></div>
        <select className="form-input" value={status} onChange={(e)=>setStatus(e.target.value)}><option value="">All statuses</option><option>Pending Review</option><option>Approved</option><option>Rejected</option></select>
      </div>
      {previewError && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{previewError}</p>}
    </div>
    <div className="grid gap-4">
      {Object.keys(grouped).length ? Object.entries(grouped).map(([appId, docs]: any) => {
        const first = docs[0];
        const app = apps.find((x:any)=>x.id === Number(appId));
        return <div key={appId} className="rounded-[2rem] bg-white p-5 shadow-lg">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div><p className="text-lg font-black">{first.applicantName} <span className="text-sm text-sky-700">({first.serviceNo || 'No service number'})</span></p><p className="text-sm text-slate-600">{first.rank || '—'} • {first.unit || '—'} • {docs.length} upload(s)</p></div>
            <div className="flex flex-wrap gap-2"><button className="rounded-xl bg-sky-900 px-4 py-2 text-sm font-black text-white" onClick={()=>staffApi.downloadApplicationUploadsZip(Number(appId), `${first.serviceNo || 'applicant'}_uploads.zip`)}>Download All ZIP</button>{app && <button className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-black text-white" onClick={()=>{setSelected(app); setActiveTab('review')}}>Open Profile</button>}</div>
          </div>
          <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[850px] border-collapse text-sm"><thead><tr className="bg-sky-900 text-white"><th className="tbl">Document Type</th><th className="tbl">File Name</th><th className="tbl">Status</th><th className="tbl">Uploaded</th><th className="tbl">Size</th><th className="tbl">Actions</th></tr></thead><tbody>{docs.map((d:any)=><tr key={d.id} className="border-b hover:bg-sky-50"><td className="tbl font-bold">{d.documentType || 'General'}</td><td className="tbl">{d.fileName || 'document'}</td><td className="tbl"><StatusPill value={d.status}/></td><td className="tbl">{d.uploadedAt || '—'}</td><td className="tbl">{size(d.fileSize)}</td><td className="tbl"><div className="flex gap-2"><button className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-black text-white" onClick={()=>openPreview(d)}>Preview</button><button className="rounded-lg bg-sky-900 px-3 py-2 text-xs font-black text-white" onClick={()=>run(()=>staffApi.downloadUpload(d.id, d.fileName || 'document'))}>Download</button></div></td></tr>)}</tbody></table></div>
        </div>
      }) : <p className="rounded-[2rem] bg-white p-8 text-center text-slate-500 shadow-lg">No applicant upload found.</p>}
    </div>
    <UploadPreviewModal preview={preview} closePreview={closePreview} />
  </div>;
}

function RetirementSignalWorkspace({ rows, form, setForm, save, run }: any) {
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterRank, setFilterRank] = useState('all');
  const [filterSource, setFilterSource] = useState('all');
  const [search, setSearch] = useState('');
  const [importCategory, setImportCategory] = useState('Officers');
  const [importSummary, setImportSummary] = useState<any>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const signalCategories = ['Officers','Airmen/Airwomen','Deceased Personnel'];
  const ranks = form.category === 'Officers' ? OFFICER_RANKS : AIRMEN_RANKS;
  const update = (k:string, v:string) => setForm((c:any)=>({...c,[k]:v, ...(k === 'category' ? { rank: '' } : {})}));
  const resetForm = () => { setEditingId(null); setForm({ fullName: '', serviceNumber: '', signalReference: '', rank: '', category: 'Officers', retirementDate: '', note: '' }); };
  const visibleRows = rows.filter((r:any) => {
    const haystack = `${r.fullName || ''} ${r.serviceNumber || ''} ${r.rank || ''} ${r.signalReference || ''}`.toLowerCase();
    return (filterCategory === 'all' || r.category === filterCategory) && (filterRank === 'all' || r.rank === filterRank) && (filterSource === 'all' || (r.source || 'manual') === filterSource) && (!search || haystack.includes(search.toLowerCase()));
  });
  const grouped = visibleRows.reduce((acc:any, r:any) => { const key = r.category || 'Officers'; (acc[key] ||= []).push(r); return acc; }, {});
  const beginEdit = (r:any) => { setEditingId(r.id); setForm({ fullName: r.fullName || '', serviceNumber: r.serviceNumber || '', signalReference: r.signalReference || '', rank: r.rank || '', category: r.category || 'Officers', retirementDate: r.retirementDate || '', note: r.note || '' }); };
  const submit = () => run(() => editingId ? staffApi.updateRetirementSignal(editingId, form) : staffApi.saveRetirementSignal(form));
  const importCsv = async (file?: File) => {
    if (!file) return;
    const csvText = await file.text();
    const result = await run(() => staffApi.importRetirementSignalsCsv({ csvText, category: importCategory }));
    setImportSummary(result?.summary || null);
  };
  return <div className="mt-6 grid gap-6 2xl:grid-cols-[400px_minmax(0,1fr)]">
    <div className="space-y-6">
      <div className="rounded-[2rem] bg-white p-6 shadow-xl">
        <h3 className="text-2xl font-black">PMG Signal Lists</h3>
        <p className="mt-1 text-sm text-slate-600">Retiring personnel use Officers or Airmen/Airwomen. NOK users can only register when the deceased service number is saved under Deceased Personnel. Every saved record links into Form 9B Registry by service number.</p>
        <div className="mt-5 space-y-3">
          <FieldSmall label="Full name" value={form.fullName} onChange={(v:string)=>update('fullName',v)} />
          <FieldSmall label="Service number" value={form.serviceNumber} onChange={(v:string)=>update('serviceNumber',v)} />
          <label className="block"><span className="text-sm font-black text-slate-700">Category</span><select className="form-input mt-1" value={form.category} onChange={(e)=>update('category', e.target.value)}>{signalCategories.map(c=><option key={c}>{c}</option>)}</select></label>
          <label className="block"><span className="text-sm font-black text-slate-700">Rank</span><select className="form-input mt-1" value={form.rank} onChange={(e)=>update('rank', e.target.value)}><option value="">Select rank</option>{ranks.map((r:string)=><option key={r}>{r}</option>)}</select></label>
          <FieldSmall label="Signal reference" value={form.signalReference} onChange={(v:string)=>update('signalReference',v)} />
          <FieldSmall label="Retirement / Death date" value={form.retirementDate} onChange={(v:string)=>update('retirementDate',v)} type="date" />
          <textarea className="form-input min-h-24" placeholder="Signal note" value={form.note} onChange={(e)=>update('note',e.target.value)} />
          <div className="grid gap-2 sm:grid-cols-2"><button className="staff-btn status-action w-full" onClick={submit}>{editingId ? 'Update Personnel' : 'Save Personnel'}</button><button className="staff-btn bg-slate-700 w-full" onClick={resetForm}>Clear</button></div>
        </div>
      </div>
      <div className="rounded-[2rem] bg-white p-6 shadow-xl">
        <h3 className="text-xl font-black">CSV Import</h3>
        <p className="mt-1 text-sm text-slate-600">Upload CSV with: service_number, rank, full_name, signal_reference, retirement_date, note. Select Deceased Personnel when importing deceased records for NOK account validation.</p>
        <div className="mt-4 space-y-3">
          <label className="block"><span className="text-sm font-black text-slate-700">Import category</span><select className="form-input mt-1" value={importCategory} onChange={(e)=>setImportCategory(e.target.value)}>{signalCategories.map(c=><option key={c}>{c}</option>)}</select></label>
          <input type="file" accept=".csv,text/csv" className="form-input" onChange={(e)=>importCsv(e.target.files?.[0])}/>
          <button className="staff-btn bg-sky-900 w-full" onClick={()=>run(()=>staffApi.downloadRetirementSignalTemplate())}>Download CSV Template</button>
          <button className="staff-btn bg-indigo-800 w-full" onClick={()=>run(()=>staffApi.syncRetirementSignalsRegistry())}>Sync Signal List to Form 9B Registry</button>
          {importSummary && <div className="rounded-2xl bg-sky-50 p-4 text-sm font-bold text-sky-950"><p>Batch: {importSummary.batch}</p><p>Imported: {importSummary.imported} • Updated: {importSummary.updated} • Registry Created: {importSummary.registryCreated || 0} • Registry Updated: {importSummary.registryUpdated || 0} • Invalid: {importSummary.invalid?.length || 0}</p>{importSummary.invalid?.length ? <p className="mt-1 text-red-700">Some rows were rejected. Check service number and full name.</p> : null}</div>}
        </div>
      </div>
    </div>
    <div className="rounded-[2rem] bg-white p-6 shadow-xl">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"><h3 className="text-xl font-black">Personnel on PMG Signal Lists</h3><div className="flex flex-wrap gap-2"><input className="rounded-xl border px-3 py-2 text-sm font-bold" value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="Search name/service no"/><select className="rounded-xl border px-3 py-2 text-sm font-bold" value={filterCategory} onChange={(e)=>setFilterCategory(e.target.value)}><option value="all">All categories</option>{signalCategories.map(c=><option key={c}>{c}</option>)}</select><select className="rounded-xl border px-3 py-2 text-sm font-bold" value={filterSource} onChange={(e)=>setFilterSource(e.target.value)}><option value="all">All sources</option><option value="manual">Manual</option><option value="csv">CSV</option></select><select className="rounded-xl border px-3 py-2 text-sm font-bold" value={filterRank} onChange={(e)=>setFilterRank(e.target.value)}><option value="all">All ranks</option>{ALL_NAF_RANKS.map(r=><option key={r}>{r}</option>)}</select></div></div>
      <div className="mt-4 space-y-6">{Object.keys(grouped).length ? Object.entries(grouped).map(([cat, items]: any)=><div key={cat}><h4 className="rounded-2xl bg-sky-50 px-4 py-3 font-black text-sky-900">{cat} ({items.length})</h4><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[1050px] text-sm"><thead><tr><th className="tbl">Name</th><th className="tbl">Service No</th><th className="tbl">Rank</th><th className="tbl">Signal Ref</th><th className="tbl">Retirement / Death Date</th><th className="tbl">Source</th><th className="tbl">Actions</th></tr></thead><tbody>{items.map((r:any)=><tr key={r.id}><td className="tbl font-bold">{r.fullName}</td><td className="tbl">{r.serviceNumber}</td><td className="tbl">{r.rank || '—'}</td><td className="tbl">{r.signalReference || '—'}</td><td className="tbl">{r.retirementDate || '—'}</td><td className="tbl"><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black uppercase">{r.source || 'manual'}</span></td><td className="tbl"><div className="flex gap-2"><button className="rounded-lg bg-sky-900 px-3 py-2 text-xs font-black text-white" onClick={()=>beginEdit(r)}>Edit</button><button className="rounded-lg bg-red-700 px-3 py-2 text-xs font-black text-white" onClick={()=>{ if(confirm('Delete this retirement signal record?')) run(()=>staffApi.deleteRetirementSignal(r.id)); }}>Delete</button></div></td></tr>)}</tbody></table></div></div>) : <p className="rounded-2xl bg-slate-50 p-5 text-center text-slate-500">No PMG signal record found for the selected filter.</p>}</div>
    </div>
  </div>;
}

function DocumentUpload({ selected, run }: any) {
  const [doc, setDoc] = useState<any>({ documentType: 'Service Record', fileName: '', fileData: '', note: '' });
  const pickFile = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setDoc((c:any)=>({...c, fileName: file.name, fileData: String(reader.result || '')}));
    reader.readAsDataURL(file);
  };
  return <div className="mt-5 rounded-3xl bg-slate-50 p-4"><h4 className="font-black">PMG Document Verification</h4><p className="text-sm text-slate-600">Attach service documents and mark existing documents as approved/rejected.</p><div className="mt-3 grid gap-3 md:grid-cols-3"><input className="form-input" value={doc.documentType} onChange={(e)=>setDoc((c:any)=>({...c,documentType:e.target.value}))} placeholder="Document type"/><input type="file" className="form-input" onChange={(e)=>pickFile(e.target.files?.[0])}/><button className="staff-btn bg-sky-900" onClick={()=>run(()=>staffApi.addDocument(selected.id, doc))}>Add Document</button></div><div className="mt-3 grid gap-2">{(selected.documents || []).map((d:any)=><div key={d.id} className="flex flex-col justify-between gap-2 rounded-2xl bg-white p-3 md:flex-row md:items-center"><div><p className="font-black">{d.documentType} — {d.fileName}</p><p className="text-sm text-slate-600">{d.status}</p></div><div className="flex gap-2"><button className="rounded-xl bg-emerald-700 px-3 py-2 text-xs font-black text-white" onClick={()=>run(()=>staffApi.decideDocument(selected.id,d.id,'Approve','Verified by PMG'))}>Approve</button><button className="rounded-xl bg-red-700 px-3 py-2 text-xs font-black text-white" onClick={()=>run(()=>staffApi.decideDocument(selected.id,d.id,'Reject','Rejected by PMG'))}>Reject</button></div></div>)}</div></div>;
}


function BulkOperations({ apps, run }: any) {
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [action, setAction] = useState('send_pag');
  const [note, setNote] = useState('');
  const allVisibleSelected = apps.length > 0 && apps.every((a:any)=>selectedIds.includes(a.id));
  const toggle = (id:number) => setSelectedIds((cur)=>cur.includes(id) ? cur.filter(x=>x!==id) : [...cur, id]);
  const toggleAll = () => setSelectedIds(allVisibleSelected ? [] : apps.map((a:any)=>a.id));
  const submit = () => run(() => staffApi.bulkAction(selectedIds, action, note));
  const actionCopy:any = {
    send_pag: 'Send selected cases to PAG',
    send_pig: 'Send selected cases to PIG',
    release_form9b: 'Release Form 9B to selected applicants',
    reject: 'Reject selected applications',
    archive_completed: 'Move completed selected cases to bulk room',
  };
  return <div className="mt-6 space-y-6">
    <div className="rounded-[2rem] bg-white p-6 shadow-xl">
      <h3 className="text-2xl font-black">PMG Bulk Operations</h3>
      <p className="mt-1 text-slate-600">Apply controlled PMG actions to many cases at once. Every bulk action is written to the audit log.</p>
      <div className="mt-5 grid gap-3 lg:grid-cols-[1fr_1fr_2fr_auto]">
        <select className="form-input" value={action} onChange={(e)=>setAction(e.target.value)}>
          <option value="release_form9b">Release Form 9B</option>
          <option value="archive_completed">Archive Completed</option>
          <option value="reject">Reject Applications</option>
        </select>
        <div className="rounded-2xl bg-sky-50 px-4 py-3 font-black text-sky-900">Selected: {selectedIds.length}</div>
        <input className="form-input" value={note} onChange={(e)=>setNote(e.target.value)} placeholder="Bulk action note / reason" />
        <button disabled={!selectedIds.length} onClick={submit} className="staff-btn status-action disabled:opacity-50"><ClipboardCheck className="h-5 w-5"/> Apply</button>
      </div>
      <p className="mt-3 rounded-2xl bg-amber-50 p-3 text-sm font-bold text-amber-800">{actionCopy[action]}</p>
    </div>
    <div className="rounded-[2rem] bg-white p-6 shadow-xl">
      <div className="flex items-center justify-between gap-3"><h4 className="text-xl font-black">Selectable Case List</h4><button className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-black text-white" onClick={toggleAll}>{allVisibleSelected ? 'Clear Visible' : 'Select Visible'}</button></div>
      <div className="mt-4 overflow-auto"><table className="w-full min-w-[900px] text-sm"><thead><tr className="bg-sky-900 text-white"><th className="tbl">Select</th><th className="tbl">Name</th><th className="tbl">Svc No</th><th className="tbl">Category</th><th className="tbl">PMG</th><th className="tbl">PAG</th><th className="tbl">PIG</th><th className="tbl">Form 9B</th></tr></thead><tbody>{apps.length ? apps.map((a:any)=><tr key={a.id} className="border-b hover:bg-sky-50"><td className="tbl"><input type="checkbox" checked={selectedIds.includes(a.id)} onChange={()=>toggle(a.id)} /></td><td className="tbl font-black">{a.fullName || 'Unnamed'}</td><td className="tbl">{a.serviceNo || '—'}</td><td className="tbl">{appCategory(a)}</td><td className="tbl"><StatusPill value={a.pmgStatus}/></td><td className="tbl"><StatusPill value={a.pagStatus}/></td><td className="tbl"><StatusPill value={a.pigStatus}/></td><td className="tbl"><StatusPill value={a.form9bStatus}/></td></tr>) : <tr><td colSpan={10} className="tbl text-center text-slate-500">No case matches the current filters.</td></tr>}</tbody></table></div>
    </div>
  </div>;
}

function BulkRoom({ apps, setSelected, setActiveTab, run }: any) {
  const rows = apps.filter((a:any) => a.archivedAt || a.status === 'Completed' || (a.pagStatus === 'Cleared' && a.pigStatus === 'Cleared' && ['Applicant Approved','Final Approved'].includes(a.form9bStatus)));
  return <div className="mt-6 rounded-[2rem] bg-white p-6 shadow-xl"><h3 className="text-2xl font-black">Completed Cases Bulk Room</h3><p className="mt-1 text-slate-600">Finalized cases are stored here for PMG reference and export.</p><div className="mt-5 grid gap-3">{rows.length ? rows.map((a:any)=><div key={a.id} className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4"><div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between"><div><p className="font-black">{a.fullName || 'Unnamed'} <span className="text-sm text-emerald-700">({a.serviceNo})</span></p><p className="text-sm text-slate-700">Pickup: {a.certificateCollectionLocation || 'Not selected'} • Archived: {a.archivedAt || 'Ready'}</p></div><div className="flex gap-2"><button className="rounded-xl bg-sky-800 px-4 py-2 font-bold text-white" onClick={()=>{setSelected(a); setActiveTab('review')}}>Open</button><button className="rounded-xl bg-emerald-700 px-4 py-2 font-bold text-white" onClick={()=>run(()=>staffApi.archiveCompleted(a.id))}>Archive</button></div></div></div>) : <p className="rounded-2xl bg-slate-50 p-5 text-slate-500">No completed case yet.</p>}</div></div>;
}


function fmt(value: any) {
  if (!value) return 'Never';
  try { return new Date(value).toLocaleString(); } catch { return String(value); }
}

function PmgStaffUsersPanel({ rows = [], form, setForm, create, run, currentStaff }: any) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<any>({});
  const [originalEditForm, setOriginalEditForm] = useState<any>({});
  const [resetId, setResetId] = useState<number | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [confirmAction, setConfirmAction] = useState<any>(null);
  const update = (k: string, v: string) => setForm((cur:any) => ({ ...cur, [k]: v }));
  const askConfirm = (config:any) => setConfirmAction(config);
  const closeConfirm = () => setConfirmAction(null);
  const executeConfirm = () => {
    if (!confirmAction?.onConfirm) return closeConfirm();
    const action = confirmAction.onConfirm;
    closeConfirm();
    action();
  };
  const startEdit = (u:any) => {
    const nextForm = { name: u.displayName || '', serviceNumber: u.serviceNumber || '', rank: u.rank || '', username: u.username || '', pmgRole: u.pmgRole || 'CLERK', isActive: u.isActive !== false };
    setEditingId(u.id);
    setEditForm(nextForm);
    setOriginalEditForm(nextForm);
    setResetId(null);
  };
  const saveEditNow = () => run(async () => {
    if (!editingId) throw new Error('Select a staff user first');
    const r = await staffApi.updatePmgUser(editingId, editForm);
    setEditingId(null);
    setOriginalEditForm({});
    return r;
  });
  const saveEdit = () => {
    const roleChanged = originalEditForm.pmgRole && originalEditForm.pmgRole !== editForm.pmgRole;
    const statusChanged = originalEditForm.isActive !== editForm.isActive;
    if (roleChanged || statusChanged) {
      askConfirm({
        tone: roleChanged ? 'warning' : (editForm.isActive === false ? 'danger' : 'info'),
        title: roleChanged ? 'Confirm Role Change' : (editForm.isActive === false ? 'Disable Staff Account?' : 'Enable Staff Account?'),
        message: roleChanged
          ? `You are changing this staff member from ${originalEditForm.pmgRole} to ${editForm.pmgRole}. This changes what the user can access in the system.`
          : (editForm.isActive === false ? 'This staff member will no longer be able to log in.' : 'This staff member will be allowed to log in again.'),
        confirmText: roleChanged ? 'Change Role' : (editForm.isActive === false ? 'Disable Account' : 'Enable Account'),
        onConfirm: saveEditNow
      });
      return;
    }
    saveEditNow();
  };
  const resetStaffPasswordNow = () => run(async () => {
    if (!resetId) throw new Error('Select a staff user first');
    const r = await staffApi.resetPmgUserPassword(resetId, resetPassword);
    setResetId(null); setResetPassword('');
    return r;
  });
  const resetStaffPassword = () => {
    const u = safeRows.find((x:any)=>x.id === resetId);
    askConfirm({
      tone: 'warning',
      title: 'Reset Staff Password?',
      message: `${u?.displayName || u?.username || 'This staff user'} will be forced to use the new temporary password. This action will be recorded in the audit log.`,
      confirmText: 'Reset Password',
      onConfirm: resetStaffPasswordNow
    });
  };
  const toggleActive = (u:any) => {
    const next = !(u.isActive !== false);
    const label = next ? 'Enable Staff Account?' : 'Disable Staff Account?';
    askConfirm({
      tone: next ? 'info' : 'danger',
      title: label,
      message: next
        ? `${u.displayName || u.username} will be allowed to log in and continue assigned duties.`
        : `${u.displayName || u.username} will no longer be able to log in until re-enabled by a PMG Admin.`,
      confirmText: next ? 'Enable Account' : 'Disable Account',
      onConfirm: () => run(() => staffApi.updatePmgUser(u.id, { isActive: next }))
    });
  };
  const deleteUser = (u:any) => {
    askConfirm({
      tone: 'danger',
      title: 'Delete Staff User?',
      message: `You are about to permanently delete ${u.displayName || u.username}. This action cannot be undone. Existing audit history remains for accountability.`,
      confirmText: 'Delete User',
      onConfirm: () => run(() => staffApi.deletePmgUser(u.id))
    });
  };
  return <div className="mt-6 grid gap-6 2xl:grid-cols-[390px_minmax(0,1fr)]">
    <div className="rounded-[2rem] bg-white p-6 shadow-xl">
      <p className="text-xs font-black uppercase tracking-widest text-sky-700">PMG Admin Only</p>
      <h3 className="mt-1 text-2xl font-black">Create PMG Staff User</h3>
      <p className="mt-2 text-sm text-slate-600">Create PMG Admin or Clerk accounts. Admins have full authority; clerks process cases without settings, audit logs, reports, or staff management access.</p>
      <div className="mt-5 space-y-3">
        <input className="form-input" placeholder="Full name" value={form.name} onChange={(e)=>update('name', e.target.value)} />
        <input className="form-input" placeholder="Service number" value={form.serviceNumber} onChange={(e)=>update('serviceNumber', e.target.value)} />
        <select className="form-input" value={form.rank} onChange={(e)=>update('rank', e.target.value)}><option value="">Select rank</option>{ALL_NAF_RANKS.map((r:string)=><option key={r} value={r}>{r}</option>)}</select>
        <input className="form-input" placeholder="Username (optional, defaults to service number)" value={form.username} onChange={(e)=>update('username', e.target.value)} />
        <input className="form-input" type="password" placeholder="Temporary password" value={form.password} onChange={(e)=>update('password', e.target.value)} />
        <select className="form-input" value={form.pmgRole} onChange={(e)=>update('pmgRole', e.target.value)}>
          <option value="CLERK">Clerk - application processing access</option>
          <option value="ADMIN">Admin - full PMG authority</option>
        </select>
        <button onClick={create} className="w-full rounded-2xl bg-sky-900 px-5 py-3 font-black text-white hover:bg-sky-800">Create Staff Account</button>
      </div>
      {editingId && <div className="mt-6 rounded-2xl border border-sky-200 bg-sky-50 p-4">
        <p className="text-xs font-black uppercase tracking-widest text-sky-700">Edit Staff User</p>
        <div className="mt-3 space-y-3">
          <input className="form-input" placeholder="Full name" value={editForm.name || ''} onChange={(e)=>setEditForm((c:any)=>({...c,name:e.target.value}))} />
          <input className="form-input" placeholder="Service number" value={editForm.serviceNumber || ''} onChange={(e)=>setEditForm((c:any)=>({...c,serviceNumber:e.target.value}))} />
          <select className="form-input" value={editForm.rank || ''} onChange={(e)=>setEditForm((c:any)=>({...c,rank:e.target.value}))}><option value="">Select rank</option>{ALL_NAF_RANKS.map((r:string)=><option key={r} value={r}>{r}</option>)}</select>
          <input className="form-input" placeholder="Username" value={editForm.username || ''} onChange={(e)=>setEditForm((c:any)=>({...c,username:e.target.value}))} />
          <div className="grid gap-3 md:grid-cols-2">
            <select className="form-input" value={editForm.pmgRole || 'CLERK'} onChange={(e)=>setEditForm((c:any)=>({...c,pmgRole:e.target.value}))}><option value="CLERK">Clerk</option><option value="ADMIN">Admin</option></select>
            <select className="form-input" value={String(editForm.isActive !== false)} onChange={(e)=>setEditForm((c:any)=>({...c,isActive:e.target.value==='true'}))}><option value="true">Active</option><option value="false">Disabled</option></select>
          </div>
          <div className="flex gap-2"><button className="staff-btn status-action" onClick={saveEdit}>Save Changes</button><button className="staff-btn bg-slate-700" onClick={()=>setEditingId(null)}>Cancel</button></div>
        </div>
      </div>}
      {resetId && <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4">
        <p className="text-xs font-black uppercase tracking-widest text-amber-700">Reset Staff Password</p>
        <input className="form-input mt-3" type="password" placeholder="New temporary password" value={resetPassword} onChange={(e)=>setResetPassword(e.target.value)} />
        <p className="mt-2 text-xs font-bold text-amber-800">Password must include uppercase, lowercase and a number. The user will be logged out.</p>
        <div className="mt-3 flex gap-2"><button className="staff-btn bg-amber-700" onClick={resetStaffPassword}>Reset Password</button><button className="staff-btn bg-slate-700" onClick={()=>setResetId(null)}>Cancel</button></div>
      </div>}
    </div>
    <div className="rounded-[2rem] bg-white p-6 shadow-xl">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div><p className="text-xs font-black uppercase tracking-widest text-sky-700">PMG Staff Register</p><h3 className="text-2xl font-black">Admin / Clerk Accounts</h3><p className="mt-1 text-sm text-slate-600">Edit details, change role, reset passwords, disable accounts, or delete staff users. Critical actions are audited.</p></div>
        <span className="w-fit rounded-full bg-sky-100 px-4 py-2 text-sm font-black text-sky-800">{safeRows.length} users</span>
      </div>
      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b text-xs uppercase tracking-widest text-slate-500"><th className="py-3">Name</th><th>Svc No</th><th>Rank</th><th>Role</th><th>Status</th><th>Last Login</th><th>Actions</th></tr></thead>
          <tbody>{safeRows.length ? safeRows.map((u:any)=><tr key={u.id} className="border-b last:border-0 align-top"><td className="py-3 font-black">{u.displayName || u.name || 'Unnamed Staff'}<p className="text-xs font-semibold text-slate-500">@{u.username || 'no-username'}</p></td><td>{u.serviceNumber || '-'}</td><td>{u.rank || '-'}</td><td><span className={`rounded-full px-3 py-1 text-xs font-black ${u.pmgRole==='ADMIN'?'bg-emerald-100 text-emerald-800':'bg-slate-100 text-slate-700'}`}>{u.pmgRole || 'CLERK'}</span></td><td><span className={`rounded-full px-3 py-1 text-xs font-black ${u.isActive === false?'bg-red-100 text-red-800':'bg-emerald-100 text-emerald-800'}`}>{u.isActive === false ? 'Disabled' : 'Active'}</span></td><td>{fmt(u.lastLoginAt)}<p className="text-xs text-slate-500">{u.lastLoginIp || '-'}</p></td><td><div className="flex min-w-[260px] flex-wrap gap-2"><button className="rounded-xl bg-sky-900 px-3 py-2 text-xs font-black text-white" onClick={()=>startEdit(u)}>Edit</button><button className="rounded-xl bg-amber-700 px-3 py-2 text-xs font-black text-white" onClick={()=>{setResetId(u.id); setEditingId(null);}}>Reset Password</button><button className="rounded-xl bg-slate-700 px-3 py-2 text-xs font-black text-white" onClick={()=>toggleActive(u)}>{u.isActive === false ? 'Enable' : 'Disable'}</button><button disabled={currentStaff?.id === u.id} className="rounded-xl bg-red-700 px-3 py-2 text-xs font-black text-white disabled:cursor-not-allowed disabled:bg-slate-300" onClick={()=>deleteUser(u)}>Delete</button></div></td></tr>) : <tr><td colSpan={7} className="py-8 text-center font-semibold text-slate-500">No PMG staff users found yet. Create the first clerk from the form.</td></tr>}</tbody>
        </table>
      </div>
    </div>
    {confirmAction && <ConfirmationModal config={confirmAction} onCancel={closeConfirm} onConfirm={executeConfirm} />}
  </div>;
}

function ConfirmationModal({ config, onCancel, onConfirm }: any) {
  const tone = config?.tone || 'info';
  const styles: any = {
    danger: { icon: '⚠️', ring: 'ring-red-100', iconBg: 'bg-red-100 text-red-700', title: 'text-red-950', confirm: 'bg-red-700 hover:bg-red-800' },
    warning: { icon: '⚠️', ring: 'ring-amber-100', iconBg: 'bg-amber-100 text-amber-700', title: 'text-amber-950', confirm: 'bg-amber-700 hover:bg-amber-800' },
    info: { icon: '✓', ring: 'ring-sky-100', iconBg: 'bg-sky-100 text-sky-700', title: 'text-sky-950', confirm: 'bg-sky-800 hover:bg-sky-900' }
  };
  const s = styles[tone] || styles.info;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className={`w-full max-w-lg rounded-[2rem] bg-white p-6 shadow-2xl ring-8 ${s.ring}`}>
        <div className="flex items-start gap-4">
          <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-2xl font-black ${s.iconBg}`}>{s.icon}</div>
          <div>
            <p className="text-xs font-black uppercase tracking-[0.25em] text-slate-500">Confirm Action</p>
            <h3 className={`mt-1 text-2xl font-black ${s.title}`}>{config?.title || 'Are you sure?'}</h3>
            <p className="mt-3 leading-7 text-slate-600">{config?.message || 'Please confirm before continuing.'}</p>
          </div>
        </div>
        <div className="mt-6 rounded-2xl bg-slate-50 p-4 text-sm font-bold text-slate-600">
          This action will be validated by the server and recorded where applicable.
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button className="rounded-2xl bg-slate-100 px-5 py-3 font-black text-slate-700 hover:bg-slate-200" onClick={onCancel}>Cancel</button>
          <button className={`rounded-2xl px-5 py-3 font-black text-white shadow-lg ${s.confirm}`} onClick={onConfirm}>{config?.confirmText || 'Confirm'}</button>
        </div>
      </div>
    </div>
  );
}


function ApplicantLoginDetailsPanel({ rows, refresh, run }: any) {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<any | null>(null);
  const [resetTarget, setResetTarget] = useState<any | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [historyUser, setHistoryUser] = useState<any | null>(null);
  const [historyRows, setHistoryRows] = useState<any[]>([]);
  const safeRows = Array.isArray(rows) ? rows : [];
  const visible = safeRows.filter((u:any) => {
    const text = `${u.serviceNumber || ''} ${u.email || ''} ${u.personnelType || ''} ${u.signalAuthority || ''} ${u.authorityType || ''}`.toLowerCase();
    return !search.trim() || text.includes(search.trim().toLowerCase());
  });
  const startEdit = (u:any) => setEditing({ ...u, serviceNumber: u.serviceNumber || '', email: u.email || '', personnelType: u.personnelType || 'Officer', authorityType: u.authorityType || '', signalAuthority: u.signalAuthority || '', isVerified: !!u.isVerified, isActive: u.isActive !== false });
  const saveEdit = () => run(async () => {
    const r = await staffApi.updateApplicantAccount(editing.id, {
      serviceNumber: editing.serviceNumber,
      email: editing.email,
      personnelType: editing.personnelType,
      authorityType: editing.authorityType,
      signalAuthority: editing.signalAuthority,
      isVerified: !!editing.isVerified,
      isActive: editing.isActive !== false
    });
    setEditing(null);
    await refresh();
    return r;
  });
  const resetPassword = () => run(async () => {
    const r = await staffApi.resetApplicantPassword(resetTarget.id, newPassword);
    setResetTarget(null); setNewPassword('');
    return r;
  });
  const toggleActive = (u:any) => run(async () => {
    const r = await staffApi.updateApplicantAccount(u.id, { isActive: !(u.isActive !== false) });
    await refresh();
    return r;
  });
  const openHistory = (u:any) => run(async () => {
    const r = await staffApi.applicantLoginHistory(u.id);
    setHistoryUser(u);
    setHistoryRows(r.logs || []);
    return { message: 'Applicant login/audit history loaded' };
  });
  return <div className="mt-6 space-y-6">
    <div className="rounded-[2rem] bg-white p-6 shadow-xl">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div><p className="text-xs font-black uppercase tracking-widest text-sky-700">PMG Admin Only</p><h3 className="text-2xl font-black">Applicant Login Details</h3><p className="mt-1 text-slate-600">View, edit, disable/enable, reset passwords, and inspect login/audit history for applicant accounts. Passwords are never shown.</p></div>
        <div className="rounded-2xl bg-sky-50 px-4 py-3 text-sm font-black text-sky-800">{visible.length} visible / {safeRows.length} total</div>
      </div>
      <div className="mt-5 flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3"><Search className="h-5 w-5 text-slate-400"/><input value={search} onChange={(e)=>setSearch(e.target.value)} className="w-full bg-transparent text-sm font-semibold outline-none" placeholder="Search applicant email, service number, authority, category..." /></div>
      <div className="mt-5 overflow-x-auto"><table className="modern-table"><thead><tr><th>Service No</th><th>Email</th><th>Category</th><th>Signal Authority</th><th>Status</th><th>Verified</th><th>Last Login</th><th>Actions</th></tr></thead><tbody>{visible.length ? visible.map((u:any)=><tr key={u.id}><td className="font-black">{u.serviceNumber || '—'}</td><td>{u.email || '—'}</td><td>{u.personnelType || '—'}</td><td>{u.signalAuthority || u.authorityType || '—'}</td><td><span className={`rounded-full px-3 py-1 text-xs font-black ${u.isActive === false?'bg-red-100 text-red-800':'bg-emerald-100 text-emerald-800'}`}>{u.isActive === false ? 'Disabled' : 'Active'}</span></td><td>{u.isVerified ? 'Yes' : 'No'}</td><td>{fmt(u.lastLoginAt)}<p className="text-xs text-slate-500">{u.lastLoginIp || '-'}</p></td><td><div className="flex min-w-[330px] flex-wrap gap-2"><button className="rounded-xl bg-sky-900 px-3 py-2 text-xs font-black text-white" onClick={()=>startEdit(u)}>Edit Login Details</button><button className="rounded-xl bg-amber-700 px-3 py-2 text-xs font-black text-white" onClick={()=>{setResetTarget(u); setNewPassword('');}}>Reset Password</button><button className="rounded-xl bg-slate-700 px-3 py-2 text-xs font-black text-white" onClick={()=>toggleActive(u)}>{u.isActive === false ? 'Enable' : 'Disable'}</button><button className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-black text-slate-700" onClick={()=>openHistory(u)}>History</button></div></td></tr>) : <tr><td colSpan={8} className="py-8 text-center font-semibold text-slate-500">No applicant login account found.</td></tr>}</tbody></table></div>
    </div>
    {editing && <div className="rounded-[2rem] border border-sky-200 bg-sky-50 p-6 shadow-xl"><h3 className="text-xl font-black">Edit Applicant Login Details</h3><p className="mt-1 text-sm font-semibold text-slate-600">This controls login identity only. Do not use this to edit submitted form biodata.</p><div className="mt-5 grid gap-4 md:grid-cols-2"><FieldSmall label="Service Number" value={editing.serviceNumber} onChange={(v:string)=>setEditing((c:any)=>({...c, serviceNumber:v}))}/><FieldSmall label="Email" value={editing.email} onChange={(v:string)=>setEditing((c:any)=>({...c, email:v}))}/><label className="block"><span className="text-xs font-black uppercase tracking-wide text-sky-700">Personnel Category</span><select className="form-input mt-1" value={editing.personnelType || ''} onChange={(e)=>setEditing((c:any)=>({...c, personnelType:e.target.value}))}><option value="Officer">Officer</option><option value="Airman/Airwoman">Airman/Airwoman</option></select></label><FieldSmall label="Authority Type" value={editing.authorityType} onChange={(v:string)=>setEditing((c:any)=>({...c, authorityType:v}))}/><FieldSmall label="Signal Authority" value={editing.signalAuthority} onChange={(v:string)=>setEditing((c:any)=>({...c, signalAuthority:v}))}/><label className="block"><span className="text-xs font-black uppercase tracking-wide text-sky-700">Account Status</span><select className="form-input mt-1" value={String(editing.isActive !== false)} onChange={(e)=>setEditing((c:any)=>({...c, isActive:e.target.value==='true'}))}><option value="true">Active</option><option value="false">Disabled</option></select></label><label className="block"><span className="text-xs font-black uppercase tracking-wide text-sky-700">Verification</span><select className="form-input mt-1" value={String(!!editing.isVerified)} onChange={(e)=>setEditing((c:any)=>({...c, isVerified:e.target.value==='true'}))}><option value="true">Verified</option><option value="false">Not Verified</option></select></label></div><div className="mt-5 flex flex-wrap gap-2"><button className="staff-btn status-action" onClick={saveEdit}>Save Applicant Login Details</button><button className="staff-btn bg-slate-700" onClick={()=>setEditing(null)}>Cancel</button></div></div>}
    {resetTarget && <div className="rounded-[2rem] border border-amber-200 bg-amber-50 p-6 shadow-xl"><h3 className="text-xl font-black text-amber-950">Reset Applicant Password</h3><p className="mt-1 text-sm font-semibold text-amber-800">Applicant: {resetTarget.serviceNumber || resetTarget.email}. The old session will be invalidated.</p><div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto_auto]"><input className="form-input" type="password" placeholder="New temporary password" value={newPassword} onChange={(e)=>setNewPassword(e.target.value)} /><button className="staff-btn bg-amber-700" onClick={resetPassword}>Reset Password</button><button className="staff-btn bg-slate-700" onClick={()=>setResetTarget(null)}>Cancel</button></div></div>}
    {historyUser && <div className="rounded-[2rem] bg-white p-6 shadow-xl"><div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between"><div><h3 className="text-xl font-black">Login / Audit History</h3><p className="text-sm text-slate-600">{historyUser.serviceNumber || historyUser.email}</p></div><button className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-black text-slate-700" onClick={()=>setHistoryUser(null)}>Close History</button></div><div className="mt-4 overflow-x-auto"><table className="modern-table"><thead><tr><th>Date</th><th>Actor</th><th>Action</th><th>Details</th></tr></thead><tbody>{historyRows.length ? historyRows.map((r:any)=><tr key={r.id}><td>{r.createdAt}</td><td>{r.actorRole} - {r.actorName}</td><td>{r.action}</td><td>{r.details || '—'}</td></tr>) : <tr><td colSpan={4}>No history found.</td></tr>}</tbody></table></div></div>}
  </div>;
}

function AuditLogPanel({ rows, meta, filter, setFilter, loadAudit }: any) {
  const from = filter.fromDate || '';
  const to = filter.toDate || '';
  const page = meta?.page || 1;
  const totalPages = meta?.totalPages || 1;
  const total = meta?.total || 0;
  const start = total ? ((page - 1) * 20) + 1 : 0;
  const end = Math.min(page * 20, total);
  const applyFilter = () => loadAudit(1, filter);
  const clearFilter = () => {
    const empty = { fromDate: '', toDate: '' };
    setFilter(empty);
    loadAudit(1, empty);
  };
  return <div className="mt-6 rounded-[2rem] bg-white p-6 shadow-xl">
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
      <div><h3 className="text-2xl font-black">PMG Audit Log</h3><p className="mt-1 text-slate-600">System activity trail visible to PMG Admin only. Newest activities appear first.</p></div>
      <div className="flex flex-wrap gap-2"><button className="staff-btn bg-emerald-700" onClick={() => staffApi.downloadAuditCsv()}>Export Audit CSV</button><div className="rounded-2xl bg-sky-50 px-4 py-3 text-sm font-black text-sky-800">Showing {start}–{end} of {total}</div></div>
    </div>
    <div className="mt-5 grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-[1fr_1fr_auto_auto]">
      <label className="block"><span className="text-xs font-black uppercase tracking-wide text-sky-700">From date</span><input type="date" className="form-input mt-1" value={from} onChange={(e)=>setFilter((c:any)=>({...c, fromDate: e.target.value}))} /></label>
      <label className="block"><span className="text-xs font-black uppercase tracking-wide text-sky-700">To date</span><input type="date" className="form-input mt-1" value={to} onChange={(e)=>setFilter((c:any)=>({...c, toDate: e.target.value}))} /></label>
      <button className="staff-btn status-action self-end" onClick={applyFilter}>Filter</button>
      <button className="staff-btn bg-slate-700 self-end" onClick={clearFilter}>Clear</button>
    </div>
    <div className="mt-5 overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="tbl">Date/Time</th><th className="tbl">Actor</th><th className="tbl">Action</th><th className="tbl">Target</th><th className="tbl">Details</th></tr></thead><tbody>{rows.length ? rows.map((r:any)=><tr key={r.id}><td className="tbl whitespace-nowrap">{r.createdAt}</td><td className="tbl font-bold">{r.actorRole} - {r.actorName}</td><td className="tbl">{r.action}</td><td className="tbl">{r.targetType} #{r.targetId || ''}</td><td className="tbl">{r.details || '—'}</td></tr>) : <tr><td colSpan={5} className="tbl text-center text-slate-500">No audit logs found for this filter.</td></tr>}</tbody></table></div>
    <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm font-bold text-slate-600">Page {page} of {totalPages}</p>
      <div className="flex gap-2">
        <button disabled={page <= 1} onClick={()=>loadAudit(page - 1, filter)} className="rounded-xl bg-slate-800 px-4 py-2 font-black text-white disabled:cursor-not-allowed disabled:bg-slate-300">Previous</button>
        <button disabled={page >= totalPages} onClick={()=>loadAudit(page + 1, filter)} className="rounded-xl bg-sky-900 px-4 py-2 font-black text-white disabled:cursor-not-allowed disabled:bg-slate-300">Next</button>
      </div>
    </div>
  </div>;
}

function ClerkSettingsPanel({ staff, run }: any) {
  const [username, setUsername] = useState(staff?.username || '');
  const [passwords, setPasswords] = useState<any>({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const updateUsername = () => run(async () => {
    const r = await staffApi.updateUsername({ username });
    localStorage.removeItem('nafStaffToken');
    setTimeout(()=>{ window.location.href = '/admin'; }, 800);
    return r;
  });
  const changePassword = () => run(async () => {
    const r = await staffApi.changePassword(passwords);
    localStorage.removeItem('nafStaffToken');
    setTimeout(()=>{ window.location.href = '/admin'; }, 800);
    return r;
  });
  return <div className="mt-6 space-y-6">
    <div className="rounded-[2rem] bg-white p-6 shadow-xl"><p className="text-xs font-black uppercase tracking-widest text-sky-700">Clerk Settings</p><h3 className="mt-1 text-2xl font-black">My Login Details</h3><p className="mt-1 text-slate-600">Clerks can update only their own username and password. System controls remain PMG Admin-only.</p><div className="mt-5 grid gap-4 md:grid-cols-[1fr_auto]"><FieldSmall label="Username" value={username} onChange={setUsername} /><button className="staff-btn status-action self-end" onClick={updateUsername}>Update Username</button></div></div>
    <div className="rounded-[2rem] bg-white p-6 shadow-xl"><h3 className="text-2xl font-black">Change Password</h3><p className="mt-1 text-slate-600">After changing your password, you will be logged out. Use at least 8 characters with uppercase, lowercase, and a number.</p><div className="mt-5 grid gap-4 md:grid-cols-3"><FieldSmall type="password" label="Current password" value={passwords.currentPassword} onChange={(v:string)=>setPasswords((c:any)=>({...c,currentPassword:v}))} /><FieldSmall type="password" label="New password" value={passwords.newPassword} onChange={(v:string)=>setPasswords((c:any)=>({...c,newPassword:v}))} /><FieldSmall type="password" label="Confirm new password" value={passwords.confirmPassword} onChange={(v:string)=>setPasswords((c:any)=>({...c,confirmPassword:v}))} /></div><button className="staff-btn bg-slate-800 mt-5" onClick={changePassword}>Change Password</button></div>
  </div>;
}


function CertifyingOfficerPanel({ run }: any) {
  const blankProfile = { id: '', name: '', rank: '', appointment: 'Certifying Officer', unit: '051 PMG - IKEJA', signature: '', makeActive: true };
  const [profiles, setProfiles] = useState<any[]>([]);
  const [active, setActive] = useState<any>(blankProfile);
  const [form, setForm] = useState<any>(blankProfile);
  const [editing, setEditing] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const load = () => staffApi.getCertifyingOfficer().then((res:any)=>{
    const list = res.profiles || (res.profile?.id ? [res.profile] : []);
    setProfiles(list);
    setActive(res.profile || list.find((p:any)=>p.isActive) || blankProfile);
    setForm(res.profile || blankProfile);
    setEditing(!res.profile?.configured);
    setLoaded(true);
  }).catch(()=>setLoaded(true));
  useEffect(() => { load(); }, []);
  const update = (k:string, v:string) => setForm((c:any)=>({...c,[k]:v}));
  const editProfile = (p:any) => { setForm({ ...blankProfile, ...(p || {}), makeActive: true }); setEditing(true); };
  const addNew = () => { setForm({ ...blankProfile, id: '', name: '', rank: '', appointment: 'Certifying Officer', unit: '051 PMG - IKEJA', signature: '', makeActive: true }); setEditing(true); };
  const save = () => {
    if (!form.name || !form.rank || !form.signature) { alert('Name, rank and signature are compulsory before saving the Certifying Officer profile.'); return; }
    return run(() => staffApi.saveCertifyingOfficer({ ...form, makeActive: true }).then((r:any)=>{
      const list = r.profiles || (r.profile ? [r.profile] : []);
      setProfiles(list); setActive(r.profile || list.find((p:any)=>p.isActive) || form); setForm(r.profile || form); setEditing(false); return r;
    }));
  };
  const activate = (p:any) => run(() => staffApi.saveCertifyingOfficer({ ...p, makeActive: true }).then((r:any)=>{ const list = r.profiles || []; setProfiles(list); setActive(r.profile || p); setEditing(false); return r; }));
  if (!loaded) return <div className="rounded-[2rem] bg-white p-6 shadow-xl dark:bg-slate-900">Loading Certifying Officer profile...</div>;
  return <div className="space-y-6">
    <div className="rounded-[2rem] bg-white p-6 shadow-xl dark:bg-slate-900">
      <p className="text-xs font-black uppercase tracking-widest text-sky-700 dark:text-sky-300">Central Signing Authority</p>
      <h3 className="mt-2 text-3xl font-black text-slate-950 dark:text-white">Certifying Officer Setup</h3>
      <p className="mt-2 max-w-4xl text-sm font-semibold text-slate-600 dark:text-slate-300">Manage certifying officers. The active officer is used for new Form 9B and certificate documents.</p>
    </div>

    {!editing && <div className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-700 dark:text-emerald-300">Active Certifying Officer Summary</p>
          <h4 className="mt-2 text-2xl font-black text-slate-950 dark:text-white">{active?.configured ? `${active.rank || ''} ${active.name || ''}`.trim() : 'No active certifying officer configured'}</h4>
          <p className="mt-2 text-sm font-semibold text-slate-600 dark:text-slate-300">This is the officer currently applied to new Form 9B and certificate documents.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button className="staff-btn status-action" onClick={()=>editProfile(active)}>{active?.configured ? 'Edit Active Officer' : 'Create Officer Profile'}</button>
          <button className="staff-btn bg-slate-800" onClick={addNew}>Add Another Officer</button>
        </div>
      </div>
      <div className="mt-6 rounded-[1.75rem] border border-slate-200 bg-slate-50 p-6 dark:border-slate-700 dark:bg-slate-800">
        <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
          <div className="grid gap-4 md:grid-cols-2">
            <Mini label="Name" value={active?.name || 'Not set'} />
            <Mini label="Rank" value={active?.rank || 'Not set'} />
            <Mini label="Appointment" value={active?.appointment || 'Certifying Officer'} />
            <Mini label="Unit / Office" value={active?.unit || '051 PMG - IKEJA'} />
            <Mini label="Status" value={active?.configured ? 'Ready for document generation' : 'Incomplete'} />
            <Mini label="Last Updated" value={active?.updatedAt ? new Date(active.updatedAt).toLocaleString() : '—'} />
          </div>
          <div className="rounded-2xl bg-white p-4 text-center shadow-inner dark:bg-slate-950">
            <p className="text-xs font-black uppercase tracking-widest text-slate-500">Saved Signature</p>
            {active?.signature ? <img src={active.signature} alt="Certifying officer signature" className="mx-auto mt-4 h-28 max-w-full object-contain" /> : <div className="mt-4 flex h-28 items-center justify-center rounded-xl border border-dashed border-slate-300 text-sm font-bold text-slate-400">No signature</div>}
          </div>
        </div>
      </div>
    </div>}

    {!editing && profiles.length > 0 && <div className="rounded-[2rem] bg-white p-6 shadow-xl dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3"><h4 className="text-xl font-black text-slate-950 dark:text-white">Saved Certifying Officers</h4><button className="staff-btn bg-slate-800" onClick={addNew}>Add Officer</button></div>
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {profiles.map((p:any)=><div key={p.id || p.name} className={`rounded-3xl border p-5 ${p.isActive ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/40' : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800'}`}>
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-widest text-slate-500">{p.isActive ? 'Active Officer' : 'Saved Officer'}</p><h5 className="mt-1 text-lg font-black text-slate-950 dark:text-white">{`${p.rank || ''} ${p.name || ''}`.trim()}</h5><p className="text-sm font-semibold text-slate-600 dark:text-slate-300">{p.appointment || 'Certifying Officer'} • {p.unit || '051 PMG'}</p></div>{p.signature && <img src={p.signature} alt="signature" className="h-12 w-28 object-contain" />}</div>
          <div className="mt-4 flex flex-wrap gap-2"><button className="staff-btn bg-slate-700" onClick={()=>editProfile(p)}>Edit</button>{!p.isActive && <button className="staff-btn status-action" onClick={()=>activate(p)}>Make Active</button>}</div>
        </div>)}
      </div>
    </div>}

    {editing && <div className="rounded-[2rem] bg-white p-6 shadow-xl dark:bg-slate-900">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between"><div><p className="text-xs font-black uppercase tracking-widest text-sky-700">Officer Form</p><h4 className="text-2xl font-black text-slate-950 dark:text-white">{form.id ? 'Edit Certifying Officer' : 'Add Certifying Officer'}</h4></div><button className="staff-btn bg-slate-700" type="button" onClick={()=>{ setEditing(false); setForm(active || blankProfile); }}>Back to Summary</button></div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <Field label="Full Name"><input className="form-input" value={form.name || ''} onChange={(e)=>update('name', e.target.value.toUpperCase())} placeholder="e.g. JOHN A. DOE" /></Field>
        <Field label="Rank"><select className="form-input" value={form.rank || ''} onChange={(e)=>update('rank', e.target.value)}><option value="">Select rank</option>{ALL_NAF_RANKS.map(r=><option key={r}>{r}</option>)}</select></Field>
        <Field label="Appointment"><input className="form-input" value={form.appointment || ''} onChange={(e)=>update('appointment', e.target.value)} placeholder="e.g. Certifying Officer" /></Field>
        <Field label="Unit / Office"><select className="form-input" value={form.unit || '051 PMG - IKEJA'} onChange={(e)=>update('unit', e.target.value)}>{NAF_UNITS.map(u=><option key={u}>{u}</option>)}</select></Field>
      </div>
      <div className="mt-5 rounded-3xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800">
        <p className="mb-2 text-sm font-black uppercase tracking-wide text-slate-700 dark:text-slate-200">Officer Signature</p>
        <SignaturePad value={form.signature || ''} onChange={(sig)=>update('signature', sig)} />
        {form.signature && <p className="mt-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">Signature captured. Saving this profile will make it the active officer for newly generated documents.</p>}
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <button className="staff-btn status-action" onClick={save}>Save and Use This Officer</button>
        <button className="staff-btn bg-slate-700" type="button" onClick={()=>setForm((c:any)=>({...c, signature: ''}))}>Clear Signature</button>
        <button className="staff-btn bg-slate-500" type="button" onClick={()=>{ setEditing(false); setForm(active || blankProfile); }}>Cancel</button>
      </div>
    </div>}
  </div>;
}

function stripSystemSettings(settings:any){
  const copy = { ...(settings || {}) };
  delete copy.systemControls;
  return copy;
}

function SettingsPanel({ staff, settings, setSettings, save, run }: any) {
  const update = (k:string, v:string) => setSettings((c:any)=>({...c,[k]:v}));
  const controls = settings.systemControls || { registrationOpen: true, loginOpen: true, submissionOpen: true, maintenanceMode: false, maintenanceMessage: '', shutdownReason: '' };
  const updateControl = (k:string, v:any) => setSettings((c:any)=>({...c, systemControls: { ...(c.systemControls || controls), [k]: v }}));
  const [passwords, setPasswords] = useState<any>({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [health, setHealth] = useState<any>(null);
  const changePassword = () => run(async () => {
    const r = await staffApi.changePassword(passwords);
    localStorage.removeItem('nafStaffToken');
    setTimeout(()=>{ window.location.href = '/admin'; }, 800);
    return r;
  });
  const loadHealth = () => run(async () => { const r = await staffApi.systemHealth(); setHealth(r); return { message: 'System health refreshed' }; });
  return <div className="mt-6 space-y-6">
    <div className="rounded-[2rem] bg-white p-6 shadow-xl"><h3 className="text-2xl font-black">Personal Settings</h3><p className="mt-1 text-slate-600">These settings apply to your own staff account and dashboard view.</p>{staff?.lastLoginAt && <p className="mt-2 rounded-2xl bg-slate-50 px-4 py-2 text-xs font-bold text-slate-600">Last login: {new Date(staff.lastLoginAt).toLocaleString()} {staff.lastLoginIp ? `• IP: ${staff.lastLoginIp}` : ""}</p>}<div className="mt-5 grid gap-4 md:grid-cols-3"><FieldSmall label="Dashboard theme" value={settings.theme || ''} onChange={(v:string)=>update('theme',v)} /><FieldSmall label="Default certificate location" value={settings.defaultCertificateLocation || ''} onChange={(v:string)=>update('defaultCertificateLocation',v)} /><FieldSmall label="Dashboard density" value={settings.dashboardDensity || ''} onChange={(v:string)=>update('dashboardDensity',v)} /></div><button className="staff-btn status-action mt-5" onClick={save}>Save Personal Settings</button></div>
    <div className="rounded-[2rem] bg-white p-6 shadow-xl"><h3 className="text-2xl font-black">Change Password</h3><p className="mt-1 text-slate-600">After changing your password, you will be logged out for security. Use at least 8 characters with uppercase, lowercase, and a number.</p><div className="mt-5 grid gap-4 md:grid-cols-3"><FieldSmall type="password" label="Current password" value={passwords.currentPassword} onChange={(v:string)=>setPasswords((c:any)=>({...c,currentPassword:v}))} /><FieldSmall type="password" label="New password" value={passwords.newPassword} onChange={(v:string)=>setPasswords((c:any)=>({...c,newPassword:v}))} /><FieldSmall type="password" label="Confirm new password" value={passwords.confirmPassword} onChange={(v:string)=>setPasswords((c:any)=>({...c,confirmPassword:v}))} /></div><button className="staff-btn bg-slate-800 mt-5" onClick={changePassword}>Change Password</button></div>
    {staff?.role === 'PMG' && <div className="rounded-[2rem] bg-white p-6 shadow-xl"><h3 className="text-2xl font-black">PMG Applicant Portal Control</h3><p className="mt-1 text-slate-600">Only PMG can open or shut down applicant registration, login, and submission. These controls are enforced by the backend.</p><div className="mt-5 grid gap-4 md:grid-cols-2 2xl:grid-cols-4"><Toggle label="Registration Open" checked={!!controls.registrationOpen} onChange={(v:boolean)=>updateControl('registrationOpen',v)} /><Toggle label="Applicant Login Open" checked={!!controls.loginOpen} onChange={(v:boolean)=>updateControl('loginOpen',v)} /><Toggle label="Application Submission Open" checked={!!controls.submissionOpen} onChange={(v:boolean)=>updateControl('submissionOpen',v)} /><Toggle label="Maintenance Mode" checked={!!controls.maintenanceMode} onChange={(v:boolean)=>updateControl('maintenanceMode',v)} /></div><div className="mt-5 grid gap-4 md:grid-cols-2"><FieldSmall label="Portal closed message" value={controls.maintenanceMessage || ''} onChange={(v:string)=>updateControl('maintenanceMessage',v)} /><FieldSmall label="Shutdown reason / note" value={controls.shutdownReason || ''} onChange={(v:string)=>updateControl('shutdownReason',v)} /></div><button className="staff-btn status-danger mt-5" onClick={() => run(() => staffApi.saveSystemControls(settings.systemControls || controls))}>Save PMG Portal Controls</button></div>}
    {staff?.role === 'PMG' && <div className="rounded-[2rem] bg-white p-6 shadow-xl dark:bg-slate-900"><h3 className="text-2xl font-black text-slate-900 dark:text-white">Deployment & Database Safety</h3><p className="mt-1 text-slate-600 dark:text-slate-300">This build is PostgreSQL-only. Backups and restores should be handled with pg_dump/pg_restore or your managed database backup tool. In-app restore is intentionally disabled to prevent accidental data loss.</p><div className="mt-5 grid gap-4 lg:grid-cols-3"><button className="staff-btn bg-slate-800" onClick={() => staffApi.backupDatabase()}><ShieldCheck className="h-5 w-5"/> Get Backup Commands</button><button className="staff-btn bg-sky-800" onClick={loadHealth}>Check System Health</button><div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"><UploadCloud className="mb-2 h-6 w-6"/> Restore is disabled in the web UI. Use pg_restore from the server/DBA console, then restart the backend.</div></div>{health && <div className="mt-5 grid gap-3 md:grid-cols-4"><Mini label="DB Status" value={health.status} /><Mini label="Applications" value={health.applications} /><Mini label="Applicants" value={health.applicants} /><Mini label="Audit Logs" value={health.auditLogs} /></div>}<div className="mt-5 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800"><p className="font-black text-slate-900 dark:text-white">Recommended commands</p><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Backup: <code>pg_dump -Fc -f naf_separation_backup.dump $DATABASE_URL</code></p><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Restore: <code>pg_restore --clean --if-exists -d $DATABASE_URL naf_separation_backup.dump</code></p></div></div>}
  </div>;
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read selected file'));
    reader.readAsDataURL(file);
  });
}

function Toggle({ label, checked, onChange }: any) { return <button type="button" onClick={()=>onChange(!checked)} className={`rounded-2xl border p-4 text-left shadow-sm ${checked ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'}`}><span className="block text-xs font-black uppercase tracking-wide text-slate-600">{label}</span><span className={`mt-2 inline-flex rounded-full px-3 py-1 text-sm font-black ${checked ? 'bg-emerald-700 text-white' : 'bg-red-700 text-white'}`}>{checked ? 'OPEN' : 'CLOSED'}</span></button>; }

function FieldSmall({ label, value, onChange, type='text', placeholder='' }: any) { return <label className="block"><span className="text-xs font-black uppercase tracking-wide text-sky-700">{label}</span><input type={type} value={value || ''} placeholder={placeholder} onChange={(e)=>onChange(e.target.value)} className="form-input mt-1" /></label>; }
function SelectSmall({ label, value, onChange, options = [], placeholder = 'Select' }: any) { return <label className="block"><span className="text-xs font-black uppercase tracking-wide text-sky-700">{label}</span><select value={value || ''} onChange={(e)=>onChange(e.target.value)} className="form-input mt-1"><option value="">{placeholder}</option>{options.map((opt:string)=><option key={opt} value={opt}>{opt}</option>)}</select></label>; }

function Form9BApproval({ selected, run, note, setNote }: any) {
  return <div className="mt-6 grid gap-6 2xl:grid-cols-[minmax(0,1fr)_340px]">
    <div className="space-y-6">{selected ? <><ApplicantCard a={selected}/><ComparisonTable a={selected}/></> : <Empty/>}</div>
    {selected && <aside className="rounded-[2rem] bg-white p-6 shadow-xl">
      <h3 className="text-xl font-black">Approve / Release Form 9B</h3>
      <p className="mt-2 text-sm text-slate-600">Form 9B control: v{selected.form9bVersion || 0} • {selected.form9bLocked ? 'FINAL LOCKED' : 'Editable'}.</p>
      <textarea className="form-input mt-4 min-h-28" placeholder="Approval note" value={note} onChange={(e)=>setNote(e.target.value)} />
      <div className="mt-4 space-y-3">
        <StateButton done={isForm9BGenerated(selected)} activeText="Generate Form 9B" doneText="Form 9B Generated" onClick={() => run(() => staffApi.generateForm9B(selected.id, {}))} icon={<FileText className="h-5 w-5"/>} />
        <StateButton done={isForm9BReleased(selected)} activeText="Release to Applicant" doneText="Released to Applicant" onClick={() => run(() => staffApi.approveForm9B(selected.id, note))} icon={<ShieldCheck className="h-5 w-5"/>} activeClass="status-action" />
        <button disabled={selected.form9bLocked} className="staff-btn bg-emerald-700 disabled:opacity-50" onClick={() => run(() => staffApi.finalizeForm9B(selected.id, note))}><ShieldCheck className="h-5 w-5"/> {selected.form9bLocked ? 'Final Locked' : 'Final Lock Form 9B'}</button>
        <button className="staff-btn bg-slate-800" onClick={()=>run(()=>staffApi.openStaffForm9BPreview(selected.id))}><Printer className="h-5 w-5"/> Print / Save PDF</button>
      </div>
    </aside>}
  </div>;
}

function RegistryWorkspace({ records, master, setMaster, save }: any) {
  const [search, setSearch] = useState('');
  const filtered = (records || []).filter((r: any) => `${r.fullName || ''} ${r.serviceNumber || ''} ${r.rank || ''} ${r.unit || ''} ${r.afs || ''}`.toLowerCase().includes(search.toLowerCase()));
  function editRecord(r: any) {
    setMaster({ ...emptyMaster, ...r, personnelCategory: r.personnelCategory || r.category || 'Officer', rankOnRetirement: r.rankOnRetirement || r.rank || '', lastUnit: r.lastUnit || r.unit || '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function newRecord() { setMaster({ ...emptyMaster }); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  return <div className="mt-6 grid gap-6 2xl:grid-cols-[400px_minmax(0,1fr)]">
    <aside className="rounded-[2rem] bg-white p-5 shadow-xl">
      <div className="flex items-center justify-between gap-3"><div><h3 className="text-xl font-black">Saved Form 9B Records</h3><p className="text-sm text-slate-600">Retirement Signal entries appear here automatically as Form 9B registry drafts. Open a record and complete the remaining PMG details.</p></div><button onClick={newRecord} className="rounded-xl bg-sky-900 px-4 py-2 text-sm font-black text-white">New</button></div>
      <div className="mt-4 flex items-center gap-2 rounded-2xl bg-sky-50 px-4 py-3"><Search className="h-5 w-5 text-sky-700"/><input value={search} onChange={(e)=>setSearch(e.target.value)} className="w-full bg-transparent outline-none" placeholder="Search registry" /></div>
      <div className="mt-5 max-h-[760px] space-y-3 overflow-auto">{filtered.length ? filtered.map((r: any) => <button key={r.id || r.serviceNumber} onClick={()=>editRecord(r)} className="w-full rounded-2xl bg-sky-50 p-4 text-left hover:bg-sky-100"><p className="font-black">{r.fullName || 'Unnamed'}</p><p className="text-sm text-slate-700">{r.serviceNumber || 'No svc no'} • {r.rankOnRetirement || r.rank || 'Rank'} • {r.personnelCategory || r.category || 'Category'}</p><p className="text-xs text-slate-500">{r.lastUnit || r.unit || 'Unit'} • {r.afs || r.tradeCategoryAndDate || 'AFS/Trade'}</p></button>) : <p className="rounded-2xl bg-slate-50 p-4 text-slate-500">No Form 9B registry records yet. Add personnel in Retirement Signals first; they will appear here automatically.</p>}</div>
    </aside>
    <Form9BMultiStepRegistry master={master} setMaster={setMaster} save={save} />
  </div>;
}

const FORM9B_STEPS = ['Officer Particulars','Service Details','Addresses & Bank','Next of Kin','Disablement','Pension Assessment','Debts / Surcharges','Certification','Review'];
function Form9BMultiStepRegistry({ master, setMaster, save }: any) {
  const [step, setStep] = useState(0);
  const ranks = master.personnelCategory === 'Officer' ? OFFICER_RANKS : AIRMEN_RANKS;
  const update = (key: string, value: any) => setMaster({ ...master, [key]: value });
  function fileToDataUrl(file: File | null, key: string) { if (!file) return; const reader = new FileReader(); reader.onload = () => update(key, reader.result as string); reader.readAsDataURL(file); }
  return <div className="rounded-[2rem] bg-white p-6 shadow-xl">
    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center"><div><p className="text-xs font-black uppercase tracking-widest text-sky-700">PMG Source of Truth</p><h3 className="text-2xl font-black">Multi-Step Form 9B Registry</h3><p className="mt-2 text-slate-600">This is the official PMG master record. Retirement Signal entries feed this registry automatically by service number. PMG completes the remaining fields before applicant comparison and Form 9B printing.</p></div><button onClick={save} className="staff-btn max-w-xs"><ClipboardCheck className="h-5 w-5"/> Save Form 9B Registry</button></div>
    <div className="mt-6 grid gap-2 md:grid-cols-3 2xl:grid-cols-5">{FORM9B_STEPS.map((label, i) => <button key={label} onClick={()=>setStep(i)} className={`rounded-2xl px-3 py-3 text-sm font-black ${step===i?'bg-sky-900 text-white':'bg-sky-50 text-sky-900'}`}>{i+1}. {label}</button>)}</div>
    <div className="mt-6 rounded-[1.5rem] border border-sky-100 bg-sky-50/40 p-5">
      {step === 0 && <FormGrid><Field label="Category"><select className="form-input" value={master.personnelCategory || 'Officer'} onChange={(e)=>setMaster({...master, personnelCategory:e.target.value, rankOnRetirement:''})}><option>Officer</option><option>Airman/Airwoman</option></select></Field><Field label="Full Name (Surname first)"><input className="form-input" value={master.fullName || ''} onChange={(e)=>update('fullName', e.target.value)}/></Field><Field label="Service Number"><input className="form-input" value={master.serviceNumber || ''} onChange={(e)=>update('serviceNumber', e.target.value)}/></Field><Field label="Rank on Retirement"><select className="form-input" value={master.rankOnRetirement || ''} onChange={(e)=>update('rankOnRetirement', e.target.value)}><option value="">Select rank</option>{ranks.map(r=><option key={r}>{r}</option>)}</select></Field><Field label="Last Unit"><select className="form-input" value={master.lastUnit || ''} onChange={(e)=>update('lastUnit', e.target.value)}><option value="">Select unit</option>{NAF_UNITS.map(u=><option key={u}>{u}</option>)}</select></Field><Field label="Date of Birth"><input type="date" className="form-input" value={master.dateOfBirth || ''} onChange={(e)=>update('dateOfBirth', e.target.value)}/></Field><Field label="Date of Last Promotion"><input type="date" className="form-input" value={master.dateOfLastPromotion || ''} onChange={(e)=>update('dateOfLastPromotion', e.target.value)}/></Field><Field label="Trade Category & Date"><input className="form-input" value={master.tradeCategoryAndDate || ''} onChange={(e)=>update('tradeCategoryAndDate', e.target.value)}/></Field><Field label="AFS / Trade"><input className="form-input" value={master.afs || ''} onChange={(e)=>update('afs', e.target.value)}/></Field><Field label="Set / Intake"><input className="form-input" value={master.setIntake || ''} onChange={(e)=>update('setIntake', e.target.value)}/></Field><Field label="Authority for Retirement"><input className="form-input" value={master.authorityForRetirement || ''} onChange={(e)=>update('authorityForRetirement', e.target.value)} placeholder="AIRSEC/0001 DTG 123456A JAN 01"/></Field><Field label="Reason and Type of Retirement"><input className="form-input" value={master.reasonAndTypeOfRetirement || ''} onChange={(e)=>update('reasonAndTypeOfRetirement', e.target.value)}/></Field></FormGrid>}
      {step === 1 && <FormGrid><Field label="Previous Service From"><input type="date" className="form-input" value={master.previousServiceFrom || ''} onChange={(e)=>update('previousServiceFrom', e.target.value)}/></Field><Field label="Previous Service To"><input type="date" className="form-input" value={master.previousServiceTo || ''} onChange={(e)=>update('previousServiceTo', e.target.value)}/></Field><Field label="Previous Unit"><select className="form-input" value={master.previousUnit || ''} onChange={(e)=>update('previousUnit', e.target.value)}><option value="">Select unit</option>{NAF_UNITS.map(u=><option key={u}>{u}</option>)}</select></Field><Field label="Date of Enlistment/Re-enlistment"><input type="date" className="form-input" value={master.dateOfEnlistmentReenlistment || ''} onChange={(e)=>update('dateOfEnlistmentReenlistment', e.target.value)}/></Field><Field label="Present Service From"><input type="date" className="form-input" value={master.presentServiceFrom || ''} onChange={(e)=>update('presentServiceFrom', e.target.value)}/></Field><Field label="Present Service To"><input type="date" className="form-input" value={master.presentServiceTo || ''} onChange={(e)=>update('presentServiceTo', e.target.value)}/></Field><Field label="War Service"><input className="form-input" value={master.warService || ''} onChange={(e)=>update('warService', e.target.value)}/></Field><Field label="Total Length of Service"><input className="form-input" value={master.totalLengthOfService || ''} onChange={(e)=>update('totalLengthOfService', e.target.value)}/></Field><Field label="Non-Reckonable Service"><input className="form-input" value={master.nonReckonableService || ''} onChange={(e)=>update('nonReckonableService', e.target.value)}/></Field><Field label="Reason for Forfeiture"><input className="form-input" value={master.reasonForForfeiture || ''} onChange={(e)=>update('reasonForForfeiture', e.target.value)}/></Field><Field label="Reckonable Service Transferred"><input className="form-input" value={master.reckonableServiceTransferred || ''} onChange={(e)=>update('reckonableServiceTransferred', e.target.value)}/></Field><Field label="Authority for Transfer"><input className="form-input" value={master.authorityForTransfer || ''} onChange={(e)=>update('authorityForTransfer', e.target.value)}/></Field><Field label="Final Total Length of Service"><input className="form-input" value={master.finalTotalLengthOfService || ''} onChange={(e)=>update('finalTotalLengthOfService', e.target.value)}/></Field><Field label="Date Pension Starts"><input type="date" className="form-input" value={master.datePensionStarts || ''} onChange={(e)=>update('datePensionStarts', e.target.value)}/></Field><Field label="Sub-Treasury"><input className="form-input" value={master.subTreasury || 'HQ NAF'} onChange={(e)=>update('subTreasury', e.target.value)}/></Field></FormGrid>}
      {step === 2 && <FormGrid><Field label="Permanent Address for Pension"><textarea className="form-input min-h-24" value={master.permanentAddressForPension || ''} onChange={(e)=>update('permanentAddressForPension', e.target.value)}/></Field><Field label="Contact Address"><textarea className="form-input min-h-24" value={master.contactAddress || ''} onChange={(e)=>update('contactAddress', e.target.value)}/></Field><Field label="State of Origin"><select className="form-input" value={master.stateOfOrigin || ''} onChange={(e)=>update('stateOfOrigin', e.target.value)}><option value="">Select state</option>{NIGERIAN_STATES.map(s=><option key={s}>{s}</option>)}</select></Field><Field label="Email"><input type="email" className="form-input" value={master.email || ''} onChange={(e)=>update('email', e.target.value)}/></Field><Field label="Telephone Number"><input className="form-input" value={master.telNo || ''} onChange={(e)=>update('telNo', e.target.value)}/></Field><Field label="Bank Address and Account Number"><textarea className="form-input min-h-24" value={master.bankAddressAccountNo || ''} onChange={(e)=>update('bankAddressAccountNo', e.target.value)}/></Field><Field label="Name of Bank"><input className="form-input" value={master.bankName || ''} onChange={(e)=>update('bankName', e.target.value)}/></Field><Field label="Account Number"><input className="form-input" value={master.accountNumber || ''} onChange={(e)=>update('accountNumber', e.target.value)}/></Field></FormGrid>}
      {step === 3 && <FormGrid><Field label="Next of Kin Name"><input className="form-input" value={master.nextOfKin || master.nokName || ''} onChange={(e)=>update('nextOfKin', e.target.value)}/></Field><Field label="NOK Relationship"><input className="form-input" value={master.nokRelationship || ''} onChange={(e)=>update('nokRelationship', e.target.value)}/></Field><Field label="NOK Address"><textarea className="form-input min-h-24" value={master.nokAddress || ''} onChange={(e)=>update('nokAddress', e.target.value)}/></Field><Field label="NOK Phone"><input className="form-input" value={master.nokPhone || ''} onChange={(e)=>update('nokPhone', e.target.value)}/></Field><Field label="NOK Email"><input type="email" className="form-input" value={master.nokEmail || ''} onChange={(e)=>update('nokEmail', e.target.value)}/></Field><Field label="Alternate NOK Name"><input className="form-input" value={master.altNextOfKin || master.altNokName || ''} onChange={(e)=>update('altNextOfKin', e.target.value)}/></Field><Field label="Alternate NOK Relationship"><input className="form-input" value={master.altNokRelationship || ''} onChange={(e)=>update('altNokRelationship', e.target.value)}/></Field><Field label="Alternate NOK Address"><textarea className="form-input min-h-24" value={master.altNokAddress || ''} onChange={(e)=>update('altNokAddress', e.target.value)}/></Field><Field label="Alternate NOK Phone"><input className="form-input" value={master.altNokPhone || ''} onChange={(e)=>update('altNokPhone', e.target.value)}/></Field><Field label="Alternate NOK Email"><input type="email" className="form-input" value={master.altNokEmail || ''} onChange={(e)=>update('altNokEmail', e.target.value)}/></Field></FormGrid>}
      {step === 4 && <FormGrid><Field label="Disablement Nature"><input className="form-input" value={master.disablementNature || ''} onChange={(e)=>update('disablementNature', e.target.value)}/></Field><Field label="Degree of Disablement"><input className="form-input" value={master.disablementDegree || ''} onChange={(e)=>update('disablementDegree', e.target.value)}/></Field><Field label="Effective Date"><input type="date" className="form-input" value={master.disablementEffectiveDate || ''} onChange={(e)=>update('disablementEffectiveDate', e.target.value)}/></Field></FormGrid>}
      {step === 5 && <FormGrid><Field label="Last Rate of Pay"><input className="form-input" value={master.lastRateOfPay || ''} onChange={(e)=>update('lastRateOfPay', e.target.value)}/></Field><Field label="Total Qualifying Service"><input className="form-input" value={master.totalQualifyingServiceForGratuity || ''} onChange={(e)=>update('totalQualifyingServiceForGratuity', e.target.value)}/></Field><Field label="Percentage of Last Pay"><input className="form-input" value={master.percentageOfLastPay || ''} onChange={(e)=>update('percentageOfLastPay', e.target.value)}/></Field><Field label="Free Service Elements"><textarea className="form-input min-h-24" value={master.freeServiceElements || ''} onChange={(e)=>update('freeServiceElements', e.target.value)}/></Field></FormGrid>}
      {step === 6 && <FormGrid><Field label="Housing Loan"><input className="form-input" value={master.housingLoan || master.housingAndLoan || ''} onChange={(e)=>update('housingLoan', e.target.value)}/></Field><Field label="Motorcycle Advance"><input className="form-input" value={master.motorcycleAdvance || master.motorCycleAdvance || ''} onChange={(e)=>update('motorcycleAdvance', e.target.value)}/></Field><Field label="Motor Vehicle Advance"><input className="form-input" value={master.motorVehicleAdvance || ''} onChange={(e)=>update('motorVehicleAdvance', e.target.value)}/></Field><Field label="Welfare Loan"><input className="form-input" value={master.welfareLoan || ''} onChange={(e)=>update('welfareLoan', e.target.value)}/></Field><Field label="Salary Overpayment"><input className="form-input" value={master.salaryOverpayment || ''} onChange={(e)=>update('salaryOverpayment', e.target.value)}/></Field><Field label="Other Surcharges"><textarea className="form-input min-h-24" value={master.otherSurcharges || ''} onChange={(e)=>update('otherSurcharges', e.target.value)}/></Field></FormGrid>}
      {step === 7 && <FormGrid><div className="md:col-span-2 rounded-3xl border border-sky-100 bg-sky-50 p-5"><h4 className="text-lg font-black text-sky-950">Certifying Officer details are centrally managed</h4><p className="mt-2 text-sm font-semibold text-slate-600">Form 9B will automatically use the saved Certifying Officer name, rank and signature from the Certifying Officer tab. The certification date is applied automatically on the day Form 9B is generated. Use the Certifying Officer tab if the officer changes or is posted out.</p></div><Field label="Official Remarks"><textarea className="form-input min-h-28" value={master.officialRemarks || ''} onChange={(e)=>update('officialRemarks', e.target.value)}/></Field></FormGrid>}
      {step === 8 && <RegistryReview master={master} />}
    </div>
    <div className="mt-6 flex flex-col justify-between gap-3 sm:flex-row"><button disabled={step===0} onClick={()=>setStep(Math.max(0, step-1))} className="rounded-2xl bg-slate-200 px-5 py-3 font-black disabled:opacity-40">Back</button><div className="flex gap-3"><button onClick={save} className="rounded-2xl bg-emerald-700 px-5 py-3 font-black text-white">Save Progress</button><button disabled={step===FORM9B_STEPS.length-1} onClick={()=>setStep(Math.min(FORM9B_STEPS.length-1, step+1))} className="rounded-2xl bg-sky-900 px-5 py-3 font-black text-white disabled:opacity-40">Next</button></div></div>
  </div>;
}
function FormGrid({ children }: any) { return <div className="grid gap-4 md:grid-cols-2">{children}</div>; }
function RegistryReview({ master }: any) { const keys = ['personnelCategory','fullName','serviceNumber','rankOnRetirement','lastUnit','afs','setIntake','dateOfBirth','dateOfLastPromotion','dateOfEnlistmentReenlistment','authorityForRetirement','reasonAndTypeOfRetirement','totalLengthOfService','permanentAddressForPension','contactAddress','bankName','accountNumber','nextOfKin','altNextOfKin','lastRateOfPay','housingLoan']; return <div><h4 className="text-xl font-black">Review Form 9B Registry Record</h4><p className="mt-2 text-slate-600">Confirm that the PMG master record is complete before saving or printing.</p><div className="mt-5 grid gap-3 md:grid-cols-2">{keys.map(k => <div key={k} className="rounded-2xl bg-white p-4"><p className="text-xs font-black uppercase text-sky-700">{k.replace(/([A-Z])/g, ' $1')}</p><p className="font-semibold text-slate-800">{String(master[k] || '—')}</p></div>)}</div></div>; }
function ClearanceControl({ selected, run }: any) {
  return <div className="mt-6 grid gap-6 2xl:grid-cols-[minmax(0,1fr)_340px]">
    <div>{selected ? <ApplicantCard a={selected}/> : <Empty/>}</div>
    {selected && <aside className="rounded-[2rem] bg-white p-6 shadow-xl"><h3 className="text-xl font-black">Independent Department Status</h3><p className="mt-2 text-sm font-semibold text-slate-600">This case is automatically available to 081 PAG and 057 PIG after applicant submission. PMG no longer sends it manually.</p><div className="mt-4 space-y-3"><StatusPill value={selected.pagStatus || 'PAG Pending'} /><StatusPill value={selected.pigStatus || 'PIG Pending'} /><StatusPill value={selected.pmgStatus || 'PMG Pending'} /></div></aside>}
  </div>;
}

function isSent(status: any) { return !!status && !['Not Sent', 'Pending', ''].includes(String(status)); }
function isForm9BGenerated(app: any) { return !!(app?.form9bUrl || ['Draft','Generated','Released to Applicant','Applicant Approved','Applicant Query','Final Approved'].includes(String(app?.form9bStatus || ''))); }
function isForm9BReleased(app: any) { return ['Released to Applicant','Applicant Approved','Applicant Query','Final Approved'].includes(String(app?.form9bStatus || '')); }
function statusLabel(area: string, status: any) { const st = String(status || 'Pending'); if (st === 'Pending') return area + ' Pending'; if (st === 'Cleared') return area + ' Cleared'; if (st === 'Query') return area + ' Queried'; return st; }
function StateButton({ done, activeText, doneText, onClick, icon, activeClass = 'status-action' }: any) {
  return <button disabled={done} onClick={onClick} className={`status-btn ${done ? 'status-done' : activeClass}`}>
    {done ? <CheckCircle2 className="h-5 w-5"/> : icon} <span>{done ? `${doneText} ✔` : activeText}</span>
  </button>;
}

function Reports({ apps, appMeta, category, setCategory, q, setQ }: any) {
  const [busy, setBusy] = useState('');
  const [summary, setSummary] = useState<any>(null);
  useEffect(() => { staffApi.reportSummary().then(setSummary).catch(()=>{}); }, []);
  const runDownload = async (kind: 'csv' | 'backup' | 'monthly' | 'unit') => {
    try {
      setBusy(kind);
      if (kind === 'csv') await staffApi.downloadApplicationsCsv();
      if (kind === 'monthly') await staffApi.downloadMonthlyReportCsv();
      if (kind === 'unit') await staffApi.downloadUnitReportCsv();
      if (kind === 'backup') await staffApi.backupDatabase();
    } catch (e: any) {
      alert(e.message || 'Download failed');
    } finally {
      setBusy('');
    }
  };
  const totals = summary?.totals || { all: apps.length, pending: 0, completed: 0, archived: 0, rejected: 0 };
  return <div className="mt-6 space-y-6">
    <div className="rounded-[2rem] bg-white p-6 shadow-xl">
      <h3 className="text-2xl font-black">PMG Intelligence Reports & Database Backup</h3>
      <p className="mt-1 text-slate-600">Reports, exports and backup guidance.</p>
      <div className="mt-5 grid gap-4 md:grid-cols-5"><Mini label="All Cases" value={totals.all}/><Mini label="Pending" value={totals.pending}/><Mini label="Completed" value={totals.completed}/><Mini label="Archived" value={totals.archived}/><Mini label="Rejected" value={totals.rejected}/></div>
      <div className="mt-4 grid gap-3 md:grid-cols-4 2xl:grid-cols-6"><input className="form-input" value={q} onChange={(e)=>setQ(e.target.value)} placeholder="Search report"/><select className="form-input" value={category} onChange={(e)=>setCategory(e.target.value)}><option value="all">All Categories</option><option>Officer</option><option>Airman/Airwoman</option></select><button className="staff-btn" onClick={()=>runDownload('csv')} disabled={!!busy}><Printer className="h-5 w-5"/> {busy==='csv'?'Exporting...':'Full CSV'}</button><button className="staff-btn bg-sky-800" onClick={()=>runDownload('monthly')} disabled={!!busy}>Monthly CSV</button><button className="staff-btn bg-indigo-800" onClick={()=>runDownload('unit')} disabled={!!busy}>Unit CSV</button><button className="staff-btn bg-slate-800" onClick={()=>runDownload('backup')} disabled={!!busy}><ShieldCheck className="h-5 w-5"/> {busy==='backup'?'Backing up...':'DB Backup'}</button></div>
      <button className="staff-btn status-action mt-4" onClick={()=>staffApi.openCommandReport()}>Open Printable PMG Command Report</button>
    </div>
    {summary && <div className="grid gap-6 lg:grid-cols-2"><ReportBreakdown title="PMG Status" data={summary.pmgCounts}/><ReportBreakdown title="Certificate Pickup Locations" data={summary.pickupCounts}/><ReportBreakdown title="Top Units/Bases" data={summary.unitCounts}/><ReportBreakdown title="Monthly Applications" data={summary.monthlyCounts}/></div>}
    <div className="rounded-[2rem] bg-white p-6 shadow-xl"><h3 className="text-xl font-black">Filtered Applicant Report Table</h3><Results apps={apps} appMeta={appMeta}/></div>
  </div>;
}

function ReportBreakdown({ title, data }: any) {
  const entries = Object.entries(data || {});
  return <div className="rounded-[2rem] bg-white p-6 shadow-xl"><h4 className="text-xl font-black">{title}</h4><div className="mt-4 space-y-2">{entries.length ? entries.map(([k,v]: any)=><div key={k} className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3"><span className="font-bold text-slate-700">{k}</span><span className="rounded-xl bg-sky-900 px-3 py-1 text-sm font-black text-white">{v}</span></div>) : <p className="text-slate-500">No data yet.</p>}</div></div>;
}

function Results({ apps, appMeta }: any) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);
  useEffect(() => { setPage(1); }, [apps.length]);
  const total = apps.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, pages);
  const start = (currentPage - 1) * pageSize;
  const rows = apps.slice(start, start + pageSize);
  return <div className="mt-5">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 p-3"><p className="text-sm font-black text-slate-700">Showing {total ? start + 1 : 0}-{Math.min(start + pageSize, total)} of {total.toLocaleString()} filtered rows. Database total: {(appMeta?.total || total).toLocaleString()}</p><div className="flex items-center gap-2"><select className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-black" value={pageSize} onChange={(e)=>{setPageSize(Number(e.target.value)); setPage(1);}}><option value={50}>50</option><option value={100}>100</option><option value={250}>250</option></select><button className="rounded-xl bg-white px-3 py-2 text-xs font-black disabled:opacity-40" disabled={currentPage<=1} onClick={()=>setPage((p)=>Math.max(1,p-1))}>Prev</button><span className="text-xs font-black">{currentPage}/{pages}</span><button className="rounded-xl bg-white px-3 py-2 text-xs font-black disabled:opacity-40" disabled={currentPage>=pages} onClick={()=>setPage((p)=>Math.min(pages,p+1))}>Next</button></div></div>
    <div className="overflow-x-auto"><table className="w-full border-collapse text-sm"><thead><tr><th className="tbl">Name</th><th className="tbl">Svc No</th><th className="tbl">Category</th><th className="tbl">Rank</th><th className="tbl">Unit</th><th className="tbl">PMG</th><th className="tbl">Form 9B</th><th className="tbl">Age</th><th className="tbl">Action</th></tr></thead><tbody>{rows.map((a:AppRecord)=><tr key={a.id}><td className="tbl">{a.fullName}</td><td className="tbl">{a.serviceNo}</td><td className="tbl">{appCategory(a)}</td><td className="tbl">{a.rank}</td><td className="tbl">{a.lastUnit}</td><td className="tbl">{a.pmgStatus}</td><td className="tbl">{a.form9bStatus}</td><td className="tbl"><AgeBadge a={a}/></td><td className="tbl"><Link className="rounded-lg bg-sky-900 px-3 py-2 text-xs font-black text-white" to={`/admin/pmg/review/${a.id}`}>Review/Edit</Link></td></tr>)}</tbody></table></div>
  </div>;
}

function QueryInbox({ queries, apps, run }: any) {
  const [decisionNote, setDecisionNote] = useState<Record<number, string>>({});
  const open = (queries || []).filter((q: any) => q.status !== 'Resolved');
  const responded = open.filter((q: any) => String(q.status || '').includes('Responded'));
  const pending = open.filter((q: any) => !String(q.status || '').includes('Responded'));
  const applicantName = (applicationId: number) => apps.find((a: any) => a.id === applicationId)?.fullName || `Application #${applicationId}`;
  return <div className="mt-6 space-y-6">
    <div className="grid gap-5 md:grid-cols-3">
      <Mini label="All Queries" value={(queries || []).length} />
      <Mini label="Awaiting Applicant" value={pending.length} />
      <Mini label="Awaiting PMG" value={responded.length} />
    </div>
    <div className="rounded-[2rem] bg-white p-6 shadow-xl">
      <h3 className="text-2xl font-black">PMG Query Inbox</h3>
      <p className="mt-2 text-slate-600">Review applicant responses, resolve corrections, or reject and return the query again.</p>
      <div className="mt-6 space-y-4">
        {(queries || []).length ? queries.map((q: any) => <div key={q.id} className="rounded-3xl border border-sky-100 bg-sky-50 p-5">
          <div className="flex flex-col justify-between gap-3 lg:flex-row">
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-sky-700">{q.status}</p>
              <h4 className="text-xl font-black">{applicantName(q.applicationId)} — {q.subject}</h4>
              <p className="mt-2 text-slate-700"><b>PMG Query:</b> {q.message}</p>
              {q.responseMessage ? <p className="mt-2 rounded-2xl bg-white p-4 text-slate-700"><b>Applicant Response:</b><br />{q.responseMessage}</p> : <p className="mt-2 text-amber-700 font-bold">No applicant response yet.</p>}
              {q.responseAttachmentData && <a className="mt-3 inline-block rounded-xl bg-white px-4 py-2 text-sm font-black text-sky-900" href={q.responseAttachmentData} download={q.responseAttachmentName || 'query-attachment'}>Download Correction Attachment</a>}
            </div>
            <Link className="h-fit rounded-xl bg-sky-900 px-4 py-2 text-sm font-black text-white" to={`/admin/pmg/review/${q.applicationId}`}>Open File</Link>
          </div>
          <textarea className="form-input mt-4 min-h-20" placeholder="PMG decision note" value={decisionNote[q.id] || ''} onChange={(e)=>setDecisionNote((cur:any)=>({...cur, [q.id]: e.target.value}))} />
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <button className="staff-btn bg-emerald-700" onClick={()=>run(()=>staffApi.queryDecision(q.id, 'Resolve', decisionNote[q.id] || 'Correction accepted by PMG'))}>Resolve Query</button>
            <button className="staff-btn bg-amber-600" onClick={()=>run(()=>staffApi.queryDecision(q.id, 'Reject', decisionNote[q.id] || q.message))}>Reject / Return Again</button>
          </div>
        </div>) : <p className="rounded-2xl bg-slate-50 p-5 text-slate-600">No query records yet.</p>}
      </div>
    </div>
  </div>;
}



function NokClaimsPanel({ apps, run, staffRole }: any) {
  const [note, setNote] = useState('');
  const [selected, setSelected] = useState<any>(apps[0] || null);
  useEffect(()=>{ if(!selected && apps.length) setSelected(apps[0]); }, [apps.length]);
  const pending = apps.filter((a:any)=>!String(staffRole==='PAG'?a.pagStatus:a.pmgStatus || '').toLowerCase().includes('clear') && !String(staffRole==='PAG'?a.pagStatus:a.pmgStatus || '').toLowerCase().includes('verified'));
  return <div className="space-y-6">
    <div className="rounded-[2rem] bg-white p-6 shadow-xl dark:bg-slate-900">
      <p className="text-xs font-black uppercase tracking-widest text-sky-700">{staffRole === 'PAG' ? 'PAG Benefits Desk' : 'PMG NOK Desk'}</p>
      <h3 className="mt-2 text-3xl font-black text-slate-950 dark:text-white">NOK / Deceased Personnel Claims</h3>
      <p className="mt-2 text-sm font-semibold text-slate-600 dark:text-slate-300">{staffRole === 'PAG' ? 'Review death benefits, bank details and PAG queries.' : 'Verify deceased personnel details, NOK identity and supporting documents.'}</p>
    </div>
    <div className="grid gap-4 md:grid-cols-3"><WorldKpi icon={<Inbox className="h-6 w-6"/>} label="Total Claims" value={apps.length} hint="NOK records"/><WorldKpi icon={<Clock3 className="h-6 w-6"/>} label="Pending" value={pending.length} hint="Awaiting action" tone="amber"/><WorldKpi icon={<CheckCircle2 className="h-6 w-6"/>} label="Completed" value={apps.length-pending.length} hint="Verified / cleared" tone="emerald"/></div>
    <div className="grid gap-5 xl:grid-cols-[.9fr_1.2fr]">
      <div className="rounded-[2rem] bg-white p-5 shadow-xl dark:bg-slate-900"><h4 className="text-xl font-black">Claims</h4><div className="mt-4 space-y-3">{apps.length ? apps.map((a:any)=><button key={a.id} onClick={()=>setSelected(a)} className={`w-full rounded-2xl border p-4 text-left ${selected?.id===a.id?'border-sky-500 bg-sky-50':'border-slate-200 bg-white dark:bg-slate-800'}`}><p className="font-black">{a.nokFullName || a.fullName || 'NOK Claim'}</p><p className="text-sm font-semibold text-slate-500">Deceased: {a.deceasedName || '—'} • {a.deceasedServiceNo || a.serviceNo || '—'}</p><div className="mt-2 flex gap-2"><StatusPill value={a.pmgStatus}/><StatusPill value={a.pagStatus}/></div></button>) : <p className="rounded-2xl bg-slate-50 p-4 text-sm font-semibold text-slate-500">No NOK claims.</p>}</div></div>
      <div className="rounded-[2rem] bg-white p-6 shadow-xl dark:bg-slate-900">{selected ? <NokClaimDetail app={selected} note={note} setNote={setNote} run={run} staffRole={staffRole}/> : <Empty/>}</div>
    </div>
  </div>;
}
function NokClaimDetail({ app, note, setNote, run, staffRole }: any) {
  const docs = app.documents || [];
  const fields = [['NOK Name', app.nokFullName || app.fullName], ['Relationship', app.nokRelationship], ['Phone', app.nokPhone], ['Email', app.nokEmail], ['Address', app.nokAddress], ['Deceased Name', app.deceasedName], ['Svc No', app.deceasedServiceNo || app.serviceNo], ['Rank', app.deceasedRank || app.rank], ['Last Unit', app.deceasedLastUnit || app.lastUnit], ['Bank', app.nokBankName || app.bankName], ['Account No', app.nokAccountNumber || app.accountNumber]];
  return <div><div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between"><div><p className="text-xs font-black uppercase tracking-widest text-sky-700">Claim Details</p><h4 className="text-2xl font-black text-slate-950 dark:text-white">{app.nokFullName || app.fullName || 'NOK Claim'}</h4><p className="text-sm font-semibold text-slate-500">Case Type: NOK / Deceased Personnel</p></div><div className="flex gap-2"><StatusPill value={app.pmgStatus}/><StatusPill value={app.pagStatus}/></div></div><div className="mt-5 grid gap-3 md:grid-cols-2">{fields.map(([l,v]:any)=><Mini key={l} label={l} value={v || '—'}/>)}</div><div className="mt-5"><h5 className="font-black">Uploaded Documents</h5><div className="mt-3 grid gap-3 md:grid-cols-2">{docs.length ? docs.map((d:any)=><div key={d.id} className="rounded-2xl border border-slate-200 p-4"><p className="font-black">{d.documentType || 'Document'}</p><p className="text-sm text-slate-500">{d.fileName || 'Uploaded file'}</p><div className="mt-3 flex gap-2"><button className="rounded-xl bg-sky-800 px-3 py-2 text-xs font-black text-white" onClick={()=>run(()=>staffApi.viewUpload(d.id))}>Preview</button><button className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-black text-white" onClick={()=>run(()=>staffApi.downloadUpload(d.id, d.fileName || 'document'))}>Download</button></div></div>) : <p className="rounded-2xl bg-slate-50 p-4 text-sm font-semibold text-slate-500">No uploaded documents.</p>}</div></div><div className="mt-5"><label className="text-xs font-black uppercase tracking-widest text-slate-500">Action note / query</label><textarea value={note} onChange={(e)=>setNote(e.target.value)} className="form-input mt-2 min-h-24" placeholder="Enter verification note or query..." /></div><div className="mt-4 flex flex-wrap gap-3">{staffRole==='PAG' ? <><button className="staff-btn bg-emerald-700" onClick={()=>run(()=>staffApi.nokBenefitsDecision(app.id,'Cleared',note || 'NOK benefits cleared by PAG'))}>Clear Benefits</button><button className="staff-btn bg-amber-600" onClick={()=>run(()=>staffApi.nokBenefitsDecision(app.id,'Query',note || 'PAG benefits query'))}>Raise PAG Query</button></> : <><button className="staff-btn bg-emerald-700" onClick={()=>run(()=>staffApi.nokPmgDecision(app.id,'Verify',note || 'NOK claim verified by PMG'))}>Verify Claim</button><button className="staff-btn bg-amber-600" onClick={()=>run(()=>staffApi.nokPmgDecision(app.id,'Query',note || 'PMG NOK claim query'))}>Raise PMG Query</button><button className="staff-btn status-danger" onClick={()=>run(()=>staffApi.rejectApplication(app.id, note || 'NOK claim rejected by PMG'))}>Reject Claim</button></>}</div></div>;
}

function LimitedStaffView({ staff, apps, selected, setSelected, run, note, setNote, logout, error, notice }: any) {
  if (staff.role === 'PAG') return <PagDashboard staff={staff} apps={apps} selected={selected} setSelected={setSelected} run={run} note={note} setNote={setNote} logout={logout} error={error} notice={notice} />;
  if (staff.role === 'PIG') return <PigDashboard staff={staff} apps={apps} selected={selected} setSelected={setSelected} run={run} note={note} setNote={setNote} logout={logout} error={error} notice={notice} />;
  return <RoleAdminMonitor staff={staff} apps={apps} selected={selected} setSelected={setSelected} logout={logout} error={error} notice={notice} />;
}

function Badge({ label, value }: any) { return <div className="dashboard-panel rounded-2xl bg-sky-50 px-3 py-2"><p className="text-[10px] font-black uppercase tracking-wide text-sky-700">{label}</p><p className="dashboard-value mt-1 font-bold leading-snug text-slate-800">{String(value || '—')}</p></div>; }
function AgeBadge({ a }: { a: AppRecord }) {
  const status = a.ageStatus || 'normal';
  const cls = status === 'critical' ? 'bg-red-100 text-red-800 ring-red-200' : status === 'warning' ? 'bg-amber-100 text-amber-800 ring-amber-200' : 'bg-emerald-100 text-emerald-800 ring-emerald-200';
  const days = Number(a.daysSinceLastAction || 0);
  return <span className={`dashboard-chip rounded-full px-3 py-1 text-xs font-black ring-1 ${cls}`}>{a.ageLabel || 'Active'} • {days} day{days===1?'':'s'} • {a.currentStage || 'PMG'}</span>;
}
function Field({ label, children }: any) { return <label className="block"><span className="mb-2 block font-black">{label}</span>{children}</label>; }
function Empty(){ return <div className="rounded-[2rem] bg-white p-8 text-center shadow-xl"><FileText className="mx-auto h-12 w-12 text-sky-700"/><h3 className="mt-3 text-2xl font-black">No record selected</h3></div>; }
function openDiscrepancies(a: AppRecord){ return (a?.discrepancies || []).filter((d:any)=>d.status === 'Open'); }
function appCategory(a: AppRecord): 'Officer'|'Airman/Airwoman'|'Unspecified' { const v = String(a.category || a.applicant?.personnelType || a.personnelType || '').toLowerCase(); if(v.includes('officer') && !v.includes('air')) return 'Officer'; if(v.includes('airman') || v.includes('airwoman') || v.includes('airmen')) return 'Airman/Airwoman'; return 'Unspecified'; }
function isNokCase(a: any) { return String(a?.caseType || a?.applicant?.personnelType || a?.personnelType || '').toLowerCase().includes('nok') || String(a?.caseType || '').toUpperCase() === 'NOK_DECEASED'; }
function retirementApps(apps: AppRecord[]) { return apps.filter((a:any)=>!isNokCase(a)); }
function nokApps(apps: AppRecord[]) { return apps.filter((a:any)=>isNokCase(a)); }
function needsPmgReview(a: AppRecord){ return !String(a.form9bStatus || '').toLowerCase().includes('approved') || openDiscrepancies(a).length > 0; }
function buildStats(apps: AppRecord[]) { const blank = { total:0, pending:0, discrepancies:0, approved:0 }; const s:any = { officers:{...blank}, airmen:{...blank}, certificateReady: 0, signalTotal: apps.length }; for(const a of apps){ const bucket = appCategory(a)==='Officer' ? s.officers : appCategory(a)==='Airman/Airwoman' ? s.airmen : null; if(bucket){ bucket.total++; if(needsPmgReview(a)) bucket.pending++; if(openDiscrepancies(a).length) bucket.discrepancies++; if(String(a.form9bStatus||'').toLowerCase().includes('approved')) bucket.approved++; } if(isCertificateReadyCandidate(a)) s.certificateReady++; } return s; }
function isCertificateReadyCandidate(a: AppRecord) { return !isNokCase(a) && (String(a.form9bStatus||'').toLowerCase().includes('approved') || !!a.form9bLocked) && !String(a.status||'').toLowerCase().includes('reject'); }
function buildWorkflowStageCounts(apps: AppRecord[]) { return apps.reduce((acc:any, a:AppRecord) => { if(needsPmgReview(a)) acc.pmgReview++; if(!(['Applicant Approved','Final Approved'].includes(String(a.form9bStatus || '')) || a.form9bLocked)) acc.form9b++; if(String(a.pagStatus || 'Pending') !== 'Cleared') acc.pag++; if(String(a.pigStatus || 'Pending') !== 'Cleared') acc.pig++; if(isCertificateReadyCandidate(a)) acc.certificateReady++; return acc; }, { pmgReview:0, form9b:0, pag:0, pig:0, certificateReady:0 }); }
function comparisonRows(a: AppRecord) { const m = a.masterRecord || {}; const rows = [['Full Name', m.fullName, a.fullName], ['Service Number', m.serviceNumber, a.serviceNo], ['Category', m.personnelCategory || a.category, appCategory(a)], ['Rank', m.rankOnRetirement || m.rank, a.rank], ['Unit', m.lastUnit || m.unit, a.lastUnit], ['AFS/Trade', m.afs, a.afs], ['Set/Intake', m.setIntake, a.setIntake], ['Date of Birth', m.dateOfBirth, a.dateOfBirth], ['State', m.stateOfOrigin, a.stateOfOrigin]]; return rows.map(([field, registry, applicant]) => ({ field, registry, applicant, status: !registry || !applicant ? 'Missing' : String(registry).trim().toLowerCase() === String(applicant).trim().toLowerCase() ? 'Match' : 'Mismatch' })); }
function downloadCsv(apps: AppRecord[]) { const csv = [['Name','Svc No','Category','Rank','Unit','PMG','Form 9B'], ...apps.map(a=>[a.fullName,a.serviceNo,appCategory(a),a.rank,a.lastUnit,a.pmgStatus,a.form9bStatus])].map(r=>r.map(v=>`"${String(v||'').replaceAll('"','""')}"`).join(',')).join('\n'); const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'})); const a=document.createElement('a'); a.href=url; a.download='pmg_report.csv'; a.click(); URL.revokeObjectURL(url); }

function matchesQueue(a: AppRecord, queue: string) {
  if (queue === 'new') return ['Pending Review','Submitted',''].includes(String(a.pmgStatus || ''));
  if (queue === 'discrepancy') return String(a.pmgStatus || '') === 'Discrepancy Found' || openDiscrepancies(a).length > 0;
  if (queue === 'form9b') return ['Pending','Draft','Available','Awaiting PMG Release'].includes(String(a.form9bStatus || 'Pending'));
  if (queue === 'applicant_query') return String(a.form9bStatus || '') === 'Applicant Query' || Number(a.openQueryCount || 0) > 0;
  if (queue === 'clearance') return !['Not Sent','Cleared',''].includes(String(a.pagStatus || '')) || !['Not Sent','Cleared',''].includes(String(a.pigStatus || ''));
  if (queue === 'completed') return String(a.pagStatus || '') === 'Cleared' && String(a.pigStatus || '') === 'Cleared' && ['Applicant Approved','Final Approved'].includes(String(a.form9bStatus || ''));
  if (queue === 'attention') return !!a.requiresAttention;
  if (queue === 'aging') return a.ageStatus === 'warning';
  if (queue === 'stuck') return a.ageStatus === 'critical';
  return true;
}


function PagDashboard({ staff, apps, selected, setSelected, run, note, setNote, logout, error, notice }: any) {
  const { queue: routeQueue } = useParams();
  const [q, setQ] = useState('');
  const [navOpen, setNavOpen] = useState(false);
  const [darkMode, setDarkMode] = useDarkMode();
  const [showSettings, setShowSettings] = useState(false);
  const [roleSettings, setRoleSettings] = useState<any>({ dashboardDensity: 'Comfortable', defaultCertificateLocation: 'NAF Base Abuja' });
  useEffect(()=>{ staffApi.getSettings().then((r:any)=>setRoleSettings((c:any)=>({...c,...(r.settings||{})}))).catch(()=>{}); },[]);
  const validQueues = ['dashboard','financial','mortgage','nokbenefits','onhold','stuck','queried','all'];
  const active = validQueues.includes(String(routeQueue || '')) ? String(routeQueue) : 'dashboard';
  const financeVisible = apps.filter((a: AppRecord)=> String(a.status || '').toLowerCase() !== 'draft');
  const rows = financeVisible.filter((a: AppRecord) => {
    const text = `${a.fullName || ''} ${a.serviceNo || ''} ${a.rank || ''} ${a.lastUnit || ''} ${a.afs || ''} ${a.pagStatus || ''} ${a.mortgageStatus || ''}`.toLowerCase();
    const searchOk = !q.trim() || text.includes(q.trim().toLowerCase());
    if (!searchOk) return false;
    if (active === 'dashboard') return true;
    if (active === 'financial') return !isNokCase(a) && (a.pagStatus || 'Pending') !== 'Cleared';
    if (active === 'nokbenefits') return isNokCase(a);
    if (active === 'mortgage') return (a.mortgageStatus || '') !== 'Cleared' && (a.mortgageStatus || '') !== 'Not Applicable';
    if (active === 'onhold') return (a.pagStatus || '') === 'On Hold';
    if (active === 'stuck') return a.ageStatus === 'critical' || Number(a.daysSinceLastAction || 0) > 7;
    if (active === 'queried') return (a.pagStatus || '') === 'Query' || (a.mortgageStatus || '') === 'Query';
    return true;
  });
  const stats = {
    total: financeVisible.length,
    financial: apps.filter((a: AppRecord)=> String(a.status || '').toLowerCase() !== 'draft' && !isNokCase(a) && (a.pagStatus || 'Pending') !== 'Cleared').length,
    nokbenefits: apps.filter((a: AppRecord)=> String(a.status || '').toLowerCase() !== 'draft' && isNokCase(a)).length,
    mortgage: apps.filter((a: AppRecord)=> String(a.status || '').toLowerCase() !== 'draft' && (a.mortgageStatus || '') !== 'Cleared' && (a.mortgageStatus || '') !== 'Not Applicable').length,
    queried: apps.filter((a: AppRecord)=> (a.pagStatus || '') === 'Query' || (a.mortgageStatus || '') === 'Query').length,
    onhold: apps.filter((a: AppRecord)=> (a.pagStatus || '') === 'On Hold').length,
    stuck: apps.filter((a: AppRecord)=> a.ageStatus === 'critical' || Number(a.daysSinceLastAction || 0) > 7).length,
  };
  const queues = [['dashboard','Dashboard',<Activity className="h-5 w-5"/>],['financial','Financial Review',<BarChart3 className="h-5 w-5"/>],['nokbenefits','NOK Benefits Review',<Inbox className="h-5 w-5"/>],['mortgage','Mortgage / NHF',<HomeIcon/>],['onhold','On Hold',<Clock3 className="h-5 w-5"/>],['stuck','Stuck / Aging',<AlertTriangle className="h-5 w-5"/>],['queried','Queried Cases',<Inbox className="h-5 w-5"/>],['all','All Records',<FolderOpen className="h-5 w-5"/>]];
  const setActive = (id:string) => { window.history.pushState({}, '', `/admin/pag/${id}`); window.dispatchEvent(new PopStateEvent('popstate')); setNavOpen(false); };
  return <main className="min-h-screen bg-[#f4f8fc] text-slate-900"><Toast message={notice} type="success" onClose={() => {}} /><Toast message={error} type="error" onClose={() => {}} />
    {navOpen && <button aria-label="Close navigation" className="fixed inset-0 z-30 bg-slate-950/45 lg:hidden" onClick={() => setNavOpen(false)} />}
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)]">
      <aside className={`world-sidebar fixed inset-y-0 left-0 z-40 w-[280px] p-4 text-white transition-transform duration-300 lg:sticky lg:top-0 lg:translate-x-0 ${navOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center gap-3 rounded-3xl bg-white/10 p-3 ring-1 ring-white/10"><img src={nafLogo} className="h-16 w-16 object-contain"/><div><p className="text-xs font-black uppercase tracking-widest text-sky-200">NAF P.S.M.S</p><h1 className="text-lg font-black leading-tight">PAG Finance Console</h1><p className="text-xs font-bold text-sky-100">Pay & Accounts Group</p></div></div>
        <nav className="mt-7 space-y-6"><NavGroup title="PAG Workspace" items={queues} activeTab={active} setActiveTab={setActive} close={() => setNavOpen(false)} /><NavGroup title="System" items={[[ 'settings', 'Settings', <Settings className="h-5 w-5"/> ]]} activeTab={showSettings?'settings':''} setActiveTab={() => { setShowSettings(!showSettings); setNavOpen(false); }} close={() => setNavOpen(false)} /></nav>
        <div className="mt-8 rounded-3xl border border-white/10 bg-white/10 p-4"><p className="text-xs font-black uppercase text-sky-200">Signed in</p><p className="mt-1 font-black">{staff.rank || 'Staff'} {staff.displayName}</p><p className="text-sm text-sky-100">PAG Financial Authority</p></div>
        <button onClick={logout} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 font-black hover:bg-red-600"><LogOut className="h-4 w-4"/> Logout</button>
      </aside>
      <section className="dashboard-shell min-w-0 p-4 sm:p-5 lg:p-8">
        <header className="world-topbar sticky top-0 z-20 -mx-4 -mt-4 mb-5 flex items-center gap-3 border-b border-slate-200/80 bg-white/85 px-4 py-3 backdrop-blur-xl sm:-mx-5 sm:-mt-5 sm:px-5 lg:-mx-8 lg:-mt-8 lg:px-8">
          <button onClick={() => setNavOpen(true)} className="rounded-2xl bg-slate-100 p-3 text-slate-800 lg:hidden"><Menu className="h-5 w-5"/></button>
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200"><Search className="h-5 w-5 text-slate-400"/><input value={q} onChange={(e)=>setQ(e.target.value)} className="w-full bg-transparent text-sm font-semibold outline-none" placeholder="Search finance queue, service no, rank, unit..." /></div>
          <button onClick={() => setDarkMode(!darkMode)} className="rounded-2xl bg-slate-50 px-3 py-3 text-sm font-black text-slate-700 ring-1 ring-slate-200" title="Toggle dark mode">{darkMode ? '☀️ Light' : '🌙 Dark'}</button>
          <div className="hidden items-center gap-3 rounded-2xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200 sm:flex"><CalendarDays className="h-5 w-5 text-sky-700"/><div><p className="text-sm font-black">{new Date().toLocaleDateString()}</p><p className="text-xs font-bold text-slate-500">System date</p></div></div>
        </header>
        <section className="mb-5"><p className="text-sm font-black uppercase tracking-widest text-sky-700">PAG Financial Clearance Workspace</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950 sm:text-4xl">{staff.displayName}</h2><p className="mt-1 max-w-4xl text-sm font-semibold text-slate-500 sm:text-base">Finance, Mortgage/NHF, queries and clearance records.</p></section>
        {showSettings && <SettingsPanel staff={staff} settings={roleSettings} setSettings={setRoleSettings} save={() => run(() => staffApi.saveSettings(stripSystemSettings(roleSettings)))} run={run} />}
        {active === 'dashboard' && <div className="space-y-6"><div className="world-kpi-grid"><WorldKpi icon={<BarChart3 className="h-6 w-6"/>} label="Financial Queue" value={stats.financial} hint="Awaiting PAG decision" onClick={()=>setActive('financial')} />
        <WorldKpi icon={<Inbox className="h-6 w-6"/>} label="NOK Benefits" value={stats.nokbenefits} hint="Death benefit claims" tone="purple" onClick={()=>setActive('nokbenefits')} /><WorldKpi icon={<FileText className="h-6 w-6"/>} label="Mortgage / NHF" value={stats.mortgage} hint="Mortgage packages" tone="purple" trend="wave" onClick={()=>setActive('mortgage')} /><WorldKpi icon={<Clock3 className="h-6 w-6"/>} label="On Hold" value={stats.onhold} hint="Awaiting clarification" tone="amber" onClick={()=>setActive('onhold')} /><WorldKpi icon={<AlertTriangle className="h-6 w-6"/>} label="Stuck" value={stats.stuck} hint="Needs movement" tone="red" trend="down" onClick={()=>setActive('stuck')} /><WorldKpi icon={<Inbox className="h-6 w-6"/>} label="Queries" value={stats.queried} hint="Financial queries" tone="cyan" onClick={()=>setActive('queried')} /></div><div className="grid gap-5 2xl:grid-cols-[1.25fr_.9fr]"><WorldChart title="PAG Overview"/><PAGAttentionPanel rows={apps.filter((a:AppRecord)=>a.ageStatus==='critical' || (a.pagStatus || '') === 'Query' || (a.pagStatus || '') === 'On Hold')} setActive={setActive} setSelected={setSelected}/></div><PAGRecordsTable rows={rows.slice(0,8)} setSelected={setSelected} title="Recent PAG Work Items" /></div>}
        {active === 'nokbenefits' && <NokClaimsPanel apps={rows} run={run} staffRole="PAG" />}
        {active !== 'dashboard' && active !== 'nokbenefits' && <><PagQueueIntro queue={active} count={rows.length} /><PAGRecordsTable rows={rows} setSelected={setSelected} title="PAG Queue Records" /></>}
      </section>
    </div>
  </main>;
}

function PigDashboard({ staff, apps, selected, setSelected, run, note, setNote, logout, error, notice }: any) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState('dashboard');
  const [navOpen, setNavOpen] = useState(false);
  const [darkMode, setDarkMode] = useDarkMode();
  const [showSettings, setShowSettings] = useState(false);
  const [roleSettings, setRoleSettings] = useState<any>({ dashboardDensity: 'Comfortable', defaultNote: '' });
  useEffect(()=>{ staffApi.getSettings().then((r:any)=>setRoleSettings((c:any)=>({...c,...(r.settings||{})}))).catch(()=>{}); },[]);
  const visible = apps.filter((a: AppRecord)=> !isNokCase(a) && (a.pigStatus || '') !== 'Not Sent' && (a.pigStatus || '') !== 'Not Applicable');
  const rows = visible.filter((a: AppRecord)=> {
    const text = `${a.fullName || ''} ${a.serviceNo || ''} ${a.rank || ''} ${a.lastUnit || ''} ${a.pigStatus || ''}`.toLowerCase();
    const searchOk = !q.trim() || text.includes(q.trim().toLowerCase());
    if(!searchOk) return false;
    if(active === 'pending') return (a.pigStatus || '') !== 'Cleared' && (a.pigStatus || '') !== 'Query';
    if(active === 'queried') return (a.pigStatus || '') === 'Query';
    if(active === 'stuck') return a.ageStatus === 'critical' || Number(a.daysSinceLastAction || 0) > 7;
    if(active === 'cleared') return (a.pigStatus || '') === 'Cleared';
    return true;
  });
  const stats = { total: visible.length, pending: visible.filter((a:AppRecord)=>(a.pigStatus || '') !== 'Cleared' && (a.pigStatus || '') !== 'Query').length, queried: visible.filter((a:AppRecord)=>(a.pigStatus || '')==='Query').length, stuck: visible.filter((a:AppRecord)=>a.ageStatus==='critical' || Number(a.daysSinceLastAction || 0)>7).length, cleared: visible.filter((a:AppRecord)=>(a.pigStatus || '')==='Cleared').length };
  const queues = [['dashboard','Dashboard',<Activity className="h-5 w-5"/>],['pending','Approval Queue',<ShieldCheck className="h-5 w-5"/>],['queried','Queried Cases',<Inbox className="h-5 w-5"/>],['stuck','Stuck / Aging',<AlertTriangle className="h-5 w-5"/>],['all','All PIG Records',<FolderOpen className="h-5 w-5"/>]];
  return <main className="min-h-screen bg-[#f4f8fc] text-slate-900"><Toast message={notice} type="success" onClose={() => {}} /><Toast message={error} type="error" onClose={() => {}} />
    {navOpen && <button aria-label="Close navigation" className="fixed inset-0 z-30 bg-slate-950/45 lg:hidden" onClick={() => setNavOpen(false)} />}
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)]">
      <aside className={`world-sidebar fixed inset-y-0 left-0 z-40 w-[280px] p-4 text-white transition-transform duration-300 lg:sticky lg:top-0 lg:translate-x-0 ${navOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center gap-3 rounded-3xl bg-white/10 p-3 ring-1 ring-white/10"><img src={nafLogo} className="h-16 w-16 object-contain"/><div><p className="text-xs font-black uppercase tracking-widest text-sky-200">NAF P.S.M.S</p><h1 className="text-lg font-black leading-tight">057 PIG</h1><p className="text-xs font-bold text-sky-100">Retirement ID & Clearance</p></div></div>
        <nav className="mt-7 space-y-6"><NavGroup title="PIG Workspace" items={queues} activeTab={active} setActiveTab={(id:string)=>{setActive(id);setNavOpen(false)}} close={() => setNavOpen(false)} /><NavGroup title="System" items={[[ 'settings', 'Settings', <Settings className="h-5 w-5"/> ]]} activeTab={showSettings?'settings':''} setActiveTab={() => { setShowSettings(!showSettings); setNavOpen(false); }} close={() => setNavOpen(false)} /></nav>
        <div className="mt-8 rounded-3xl border border-white/10 bg-white/10 p-4"><p className="text-xs font-black uppercase text-sky-200">Signed in</p><p className="mt-1 font-black">{staff.rank || 'Staff'} {staff.displayName}</p><p className="text-sm text-sky-100">057 PIG ID Authority</p></div>
        <button onClick={logout} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 font-black hover:bg-red-600"><LogOut className="h-4 w-4"/> Logout</button>
      </aside>
      <section className="dashboard-shell min-w-0 p-4 sm:p-5 lg:p-8">
        <header className="world-topbar sticky top-0 z-20 -mx-4 -mt-4 mb-5 flex items-center gap-3 border-b border-slate-200/80 bg-white/85 px-4 py-3 backdrop-blur-xl sm:-mx-5 sm:-mt-5 sm:px-5 lg:-mx-8 lg:-mt-8 lg:px-8">
          <button onClick={() => setNavOpen(true)} className="rounded-2xl bg-slate-100 p-3 text-slate-800 lg:hidden"><Menu className="h-5 w-5"/></button>
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200"><Search className="h-5 w-5 text-slate-400"/><input value={q} onChange={(e)=>setQ(e.target.value)} className="w-full bg-transparent text-sm font-semibold outline-none" placeholder="Search investigation queue, service no, rank, unit..." /></div>
          <button onClick={() => setDarkMode(!darkMode)} className="rounded-2xl bg-slate-50 px-3 py-3 text-sm font-black text-slate-700 ring-1 ring-slate-200" title="Toggle dark mode">{darkMode ? '☀️ Light' : '🌙 Dark'}</button>
          <button onClick={()=>setActive('stuck')} className="relative rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200"><AlertTriangle className="h-5 w-5 text-red-600"/><span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 text-xs font-black text-white">{stats.stuck}</span></button>
        </header>
        <section className="mb-5"><p className="text-sm font-black uppercase tracking-widest text-sky-700">057 PIG Clearance Workspace</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950 sm:text-4xl">{staff.displayName}</h2><p className="mt-1 max-w-4xl text-sm font-semibold text-slate-500 sm:text-base">PIG clearance, retirement ID review, printing and issue records.</p></section>
        {showSettings && <SettingsPanel staff={staff} settings={roleSettings} setSettings={setRoleSettings} save={() => run(() => staffApi.saveSettings(stripSystemSettings(roleSettings)))} run={run} />}
        {active === 'dashboard' && <div className="space-y-6"><div className="world-kpi-grid"><WorldKpi icon={<ShieldCheck className="h-6 w-6"/>} label="PIG Work Queue" value={stats.pending} hint="Available cases" onClick={()=>setActive('pending')} /><WorldKpi icon={<Inbox className="h-6 w-6"/>} label="Queries Raised" value={stats.queried} hint="Returned for correction" tone="amber" onClick={()=>setActive('queried')} /><WorldKpi icon={<AlertTriangle className="h-6 w-6"/>} label="Stuck" value={stats.stuck} hint="Needs action" tone="red" trend="down" onClick={()=>setActive('stuck')} /><WorldKpi icon={<CheckCircle2 className="h-6 w-6"/>} label="Cleared" value={stats.cleared} hint="Cleared cases" tone="emerald" onClick={()=>setActive('cleared')} /><WorldKpi icon={<FolderOpen className="h-6 w-6"/>} label="Total Visible" value={stats.total} hint="All PIG cases" tone="purple" onClick={()=>setActive('all')} /></div><div className="grid gap-5 2xl:grid-cols-[1.25fr_.9fr]"><WorldChart title="PIG Overview"/><PIGAttentionPanel rows={visible.filter((a:AppRecord)=>a.ageStatus==='critical' || (a.pigStatus || '') === 'Query')} setActive={setActive} setSelected={setSelected}/></div><PIGRecordsTable rows={rows.slice(0,8)} setSelected={setSelected} run={run} note={note} setNote={setNote} title="Recent PIG Work Items" /></div>}
        {active !== 'dashboard' && <><RoleQueueIntro role="PIG" queue={active} count={rows.length} /><PIGRecordsTable rows={rows} setSelected={setSelected} run={run} note={note} setNote={setNote} title="PIG Queue Records" /></>}
        {selected && (selected.pigStatus || '') !== 'Not Sent' && <PIGRetirementIdForm app={selected} run={run} note={note} setNote={setNote} />}
      </section>
    </div>
  </main>;
}

function RoleAdminMonitor({ staff, apps, selected, setSelected, logout, error, notice }: any) {
  return <main className="min-h-screen bg-[#f4f8fc] p-5 text-slate-900"><Toast message={notice} type="success" onClose={() => {}} /><Toast message={error} type="error" onClose={() => {}} /><div className="mx-auto max-w-7xl space-y-6"><div className="world-card"><div className="flex items-center gap-4"><img src={nafLogo} className="h-16 w-16 object-contain"/><div><p className="text-xs font-black uppercase tracking-widest text-sky-700">System Monitor</p><h1 className="text-3xl font-black">{staff.role} Dashboard</h1><p className="text-slate-600">Read-only monitoring console.</p></div><button onClick={logout} className="ml-auto rounded-2xl bg-red-600 px-5 py-3 font-black text-white">Logout</button></div></div><div className="world-kpi-grid"><WorldKpi icon={<UsersRound className="h-6 w-6"/>} label="Applications" value={apps.length} hint="All visible records"/><WorldKpi icon={<AlertTriangle className="h-6 w-6"/>} label="Attention" value={apps.filter((a:AppRecord)=>a.requiresAttention).length} hint="Requires review" tone="red"/><WorldKpi icon={<CheckCircle2 className="h-6 w-6"/>} label="Completed" value={apps.filter((a:AppRecord)=>matchesQueue(a,'completed')).length} hint="Finalized cases" tone="emerald"/></div><RecentApplicationsTable apps={apps.slice(0,10)} setSelected={setSelected} setActiveTab={()=>{}} /></div></main>;
}

function HomeIcon(){ return <MapPin className="h-5 w-5"/>; }
function PAGAttentionPanel({ rows, setActive, setSelected }: any) { return <div className="world-card"><div className="flex items-center justify-between"><h3 className="world-card-title">PAG Attention Required</h3><button onClick={()=>setActive('stuck')} className="text-xs font-black text-blue-700">View all</button></div><div className="mt-4 space-y-3">{rows.length ? rows.slice(0,6).map((a:any)=><button key={a.id} onClick={()=>setSelected(a)} className="activity-row"><span className="activity-icon bg-amber-100 text-amber-700"><AlertTriangle className="h-4 w-4"/></span><span className="min-w-0 flex-1"><b>{a.fullName || 'Applicant'}</b><small>{a.pagStatus || 'Finance review'} • {a.serviceNo || '—'}</small></span><AgeBadge a={a}/></button>) : <p className="rounded-2xl bg-slate-50 p-4 text-sm font-semibold text-slate-500">No PAG item.</p>}</div></div>; }

function PIGRetirementIdForm({ app, run, note, setNote }: any) {
  const initial = app.pigIdPayload || {};
  const [data, setData] = useState<any>({
    idNumber: app.pigIdNumber || initial.idNumber || '',
    fullName: initial.fullName || app.fullName || '',
    serviceNumber: initial.serviceNumber || app.serviceNo || '',
    rank: initial.rank || app.rank || '',
    dateOfRetirement: initial.dateOfRetirement || app.dateOfRetirement || '',
    yearsOfService: initial.yearsOfService || '',
    category: initial.category || appCategory(app),
    collectionCenter: initial.collectionCenter || app.certificateCollectionLocation || '',
    passport: initial.passport || app.passportDataUrl || '',
    surname: initial.surname || '',
    otherNames: initial.otherNames || '',
    expiryDate: initial.expiryDate || '',
    height: initial.height || '',
    bloodGroup: initial.bloodGroup || '',
    dateOfBirth: initial.dateOfBirth || app.dateOfBirth || '',
    holderSignature: initial.holderSignature || '',
  });
  useEffect(()=>{
    const p = app.pigIdPayload || {};
    setData({ idNumber: app.pigIdNumber || p.idNumber || '', fullName: p.fullName || app.fullName || '', serviceNumber: p.serviceNumber || app.serviceNo || '', rank: p.rank || app.rank || '', dateOfRetirement: p.dateOfRetirement || app.dateOfRetirement || '', yearsOfService: p.yearsOfService || '', category: p.category || appCategory(app), collectionCenter: p.collectionCenter || app.certificateCollectionLocation || '', passport: p.passport || app.passportDataUrl || '', surname: p.surname || '', otherNames: p.otherNames || '', expiryDate: p.expiryDate || '', height: p.height || '', bloodGroup: p.bloodGroup || '', dateOfBirth: p.dateOfBirth || app.dateOfBirth || '', holderSignature: p.holderSignature || '' });
  }, [app?.id]);
  const update = (k:string, v:string) => setData((c:any)=>({...c,[k]:v}));
  const save = () => staffApi.updatePigRetirementIdDetails(app.id, { ...data, note });
  return <div className="mt-6 rounded-[2rem] bg-white p-6 shadow-xl ring-1 ring-sky-100">
    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
      <div><p className="text-xs font-black uppercase tracking-widest text-sky-700">057 PIG Retirement ID Workspace</p><h3 className="text-2xl font-black text-slate-950">{app.fullName || 'Applicant'} — ID details</h3><p className="mt-1 text-sm font-semibold text-slate-500">View, correct and re-release the retirement ID.</p></div>
      <div className="grid gap-2 text-xs font-black md:min-w-[280px]"><StatusPill value={app.pigStatus}/><StatusPill value={app.pigIdStatus || 'Not Started'}/><StatusPill value={app.applicantIdReviewStatus || 'Not Sent'}/></div>
    </div>
    {app.applicantIdReviewStatus === 'Correction Requested' && <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-bold text-amber-900"><b>Applicant correction request:</b> {app.applicantIdReviewNote || 'No note supplied'}</div>}
    <div className="mt-5 grid gap-4 md:grid-cols-3">
      <FieldSmall label="ID Number" value={data.idNumber} onChange={(v:string)=>update('idNumber', v)} />
      <FieldSmall label="Full Name" value={data.fullName} onChange={(v:string)=>update('fullName', v)} />
      <FieldSmall label="Service Number" value={data.serviceNumber} onChange={(v:string)=>update('serviceNumber', v)} />
      <FieldSmall label="Rank" value={data.rank} onChange={(v:string)=>update('rank', v)} />
      <FieldSmall label="Date of Retirement" value={data.dateOfRetirement} onChange={(v:string)=>update('dateOfRetirement', v)} />
      <FieldSmall label="Years of Service" value={data.yearsOfService} onChange={(v:string)=>update('yearsOfService', v)} />
      <FieldSmall label="Category" value={data.category} onChange={(v:string)=>update('category', v)} />
      <FieldSmall label="Collection Centre" value={data.collectionCenter} onChange={(v:string)=>update('collectionCenter', v)} />
      <FieldSmall label="Surname on ID" value={data.surname} onChange={(v:string)=>update('surname', v)} />
      <FieldSmall label="Other Names on ID" value={data.otherNames} onChange={(v:string)=>update('otherNames', v)} />
      <FieldSmall label="Expiry Date" value={data.expiryDate} onChange={(v:string)=>update('expiryDate', v)} />
      <FieldSmall label="Height" value={data.height} onChange={(v:string)=>update('height', v)} placeholder="e.g. 1.72m" />
      <FieldSmall label="Blood Group" value={data.bloodGroup} onChange={(v:string)=>update('bloodGroup', v)} placeholder="e.g. A+" />
      <FieldSmall label="Date of Birth" value={data.dateOfBirth} onChange={(v:string)=>update('dateOfBirth', v)} />
    </div>
    <div className="mt-5 rounded-3xl border border-slate-200 bg-slate-50 p-4">
      <p className="mb-2 text-sm font-black text-slate-900">Holder Signature for Retirement ID</p>
      <SignaturePad value={data.holderSignature || ''} onChange={(signature)=>update('holderSignature', signature)} />
      {data.holderSignature && <p className="mt-2 text-xs font-bold text-emerald-700">Holder signature captured for the ID card.</p>}
    </div>
    <div className="mt-4"><label className="text-xs font-black uppercase tracking-widest text-slate-500">PIG action note</label><textarea value={note} onChange={(e)=>setNote(e.target.value)} className="form-input mt-2 min-h-20" placeholder="Correction made, reason, or PIG processing note..." /></div>
    <div className="mt-5 flex flex-wrap gap-3">
      <button onClick={()=>run(save)} className="rounded-xl bg-sky-800 px-4 py-3 text-sm font-black text-white">Save / Re-release ID for Applicant Review</button>
      <button onClick={()=>run(()=>staffApi.generatePigRetirementId(app.id, note || 'Retirement ID generated by 057 PIG'))} className="rounded-xl bg-emerald-700 px-4 py-3 text-sm font-black text-white">Generate / Refresh From Application</button>
      {app.pigIdNumber && <button onClick={()=>run(()=>staffApi.openPigRetirementIdPreview(app.id))} className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-black text-white">Preview ID Card</button>}
      {app.applicantIdReviewStatus === 'Applicant Approved' && <button onClick={()=>run(()=>staffApi.printPigRetirementId(app.id, note || 'Printed after applicant approval'))} className="rounded-xl bg-purple-700 px-4 py-3 text-sm font-black text-white">Mark Printed</button>}
      {app.pigIdStatus === 'Printed' && <button onClick={()=>run(()=>staffApi.issuePigRetirementId(app.id, note || 'Issued to applicant'))} className="rounded-xl bg-black px-4 py-3 text-sm font-black text-white">Mark Issued</button>}
    </div>
  </div>;
}

function PIGAttentionPanel({ rows, setActive, setSelected }: any) { return <div className="world-card"><div className="flex items-center justify-between"><h3 className="world-card-title">PIG Attention Required</h3><button onClick={()=>setActive('stuck')} className="text-xs font-black text-blue-700">View all</button></div><div className="mt-4 space-y-3">{rows.length ? rows.slice(0,6).map((a:any)=><button key={a.id} onClick={()=>setSelected(a)} className="activity-row"><span className="activity-icon bg-red-100 text-red-700"><ShieldCheck className="h-4 w-4"/></span><span className="min-w-0 flex-1"><b>{a.fullName || 'Applicant'}</b><small>{a.pigStatus || 'Investigation review'} • {a.serviceNo || '—'}</small></span><AgeBadge a={a}/></button>) : <p className="rounded-2xl bg-slate-50 p-4 text-sm font-semibold text-slate-500">No PIG item.</p>}</div></div>; }
function PAGRecordsTable({ rows, setSelected, title }: any) { return <div className="world-card mt-6"><div className="flex items-center justify-between"><h3 className="world-card-title">{title}</h3><span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-black text-sky-700">{rows.length} records</span></div><div className="mt-4 overflow-x-auto"><table className="modern-table"><thead><tr><th>Name</th><th>Svc No</th><th>Rank</th><th>Unit</th><th>PAG</th><th>Mortgage</th><th>Age</th><th>Liability</th><th>Action</th></tr></thead><tbody>{rows.length ? rows.map((a:any)=><tr key={a.id}><td className="font-black">{a.fullName || 'Unnamed'}</td><td>{a.serviceNo || '—'}</td><td>{a.rank || '—'}</td><td>{a.lastUnit || '—'}</td><td><StatusPill value={a.pagStatus}/></td><td><StatusPill value={a.mortgageStatus}/></td><td><AgeBadge a={a}/></td><td>{a.pagLiabilityAmount || '—'}</td><td><Link className="rounded-xl bg-sky-900 px-4 py-2 text-sm font-black text-white" to={`/admin/pag/review/${a.id}`}>Open</Link></td></tr>) : <tr><td colSpan={9}>No records in this queue.</td></tr>}</tbody></table></div></div>; }
function PIGRecordsTable({ rows, setSelected, run, note, setNote, title }: any) { return <div className="world-card mt-6"><div className="flex items-center justify-between"><h3 className="world-card-title">{title}</h3><span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-black text-sky-700">{rows.length} records</span></div><div className="mt-4 overflow-x-auto"><table className="modern-table"><thead><tr><th>Name</th><th>Svc No</th><th>Rank</th><th>Category</th><th>PIG Approval</th><th>ID Status</th><th>Applicant Review</th><th>Action</th></tr></thead><tbody>{rows.length ? rows.map((a:any)=><tr key={a.id}><td className="font-black">{a.fullName || 'Unnamed'}</td><td>{a.serviceNo || '—'}</td><td>{a.rank || '—'}</td><td>{appCategory(a)}</td><td><StatusPill value={a.pigStatus}/></td><td><StatusPill value={a.pigIdStatus || 'Not Started'}/></td><td><StatusPill value={a.applicantIdReviewStatus || 'Not Sent'}/></td><td><div className="flex flex-wrap gap-2"><button onClick={()=>setSelected(a)} className="rounded-xl bg-slate-100 px-3 py-2 text-sm font-black text-slate-700">View</button>{a.pigStatus === 'Cleared' ? <span className="rounded-xl bg-emerald-100 px-3 py-2 text-sm font-black text-emerald-800">PIG Approved ✔</span> : <button onClick={()=>run(()=>staffApi.pigDecision(a.id,'Cleared',note || 'Approved by 057 PIG and sent for retirement ID review'))} className="rounded-xl bg-emerald-700 px-3 py-2 text-sm font-black text-white">Approve + Generate ID</button>}<button onClick={()=>run(()=>staffApi.generatePigRetirementId(a.id, note || 'Retirement ID regenerated by 057 PIG'))} className="rounded-xl bg-sky-800 px-3 py-2 text-sm font-black text-white">Regenerate ID</button>{a.pigIdNumber && <button onClick={()=>run(()=>staffApi.openPigRetirementIdPreview(a.id))} className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-black text-white">Preview ID</button>}<button onClick={()=>run(()=>staffApi.pigDecision(a.id,'Query',note || '057 PIG query raised'))} className="rounded-xl bg-amber-600 px-3 py-2 text-sm font-black text-white">Query</button>{a.applicantIdReviewStatus === 'Applicant Approved' && <button onClick={()=>run(()=>staffApi.printPigRetirementId(a.id, note || 'Printed after applicant approval'))} className="rounded-xl bg-purple-700 px-3 py-2 text-sm font-black text-white">Mark Printed</button>}{a.pigIdStatus === 'Printed' && <button onClick={()=>run(()=>staffApi.issuePigRetirementId(a.id, note || 'Issued to applicant'))} className="rounded-xl bg-black px-3 py-2 text-sm font-black text-white">Mark Issued</button>}</div></td></tr>) : <tr><td colSpan={8}>No records in this queue.</td></tr>}</tbody></table></div><div className="mt-4 rounded-2xl bg-slate-50 p-4"><label className="text-xs font-black uppercase tracking-widest text-slate-500">PIG action note</label><textarea value={note} onChange={(e)=>setNote(e.target.value)} className="form-input mt-2 min-h-20" placeholder="Enter action note..." /></div></div>; }
function RoleQueueIntro({ role, queue, count }: any) { return <div className="mt-6 rounded-[2rem] border border-sky-100 bg-white p-6 shadow-xl"><div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between"><div><p className="text-xs font-black uppercase tracking-widest text-sky-700">Current {role} Module</p><h3 className="text-2xl font-black">{queueLabel(queue)}</h3><p className="mt-2 max-w-3xl text-slate-600">Role queue records.</p></div><div className="rounded-2xl bg-sky-900 px-5 py-4 text-center text-white"><p className="text-xs font-black uppercase text-sky-200">Records</p><p className="text-3xl font-black">{count}</p></div></div></div>; }
function queueLabel(q:string){ const m:any={pending:'PIG Work Queue', queried:'Queried Cases', stuck:'Stuck / Aging Cases', all:'All Records', financial:'Financial Review Queue', mortgage:'Mortgage / NHF Queue', onhold:'On Hold Cases'}; return m[q] || 'Dashboard'; }

function PagQueueIntro({ queue, count }: any) {
  const copy: any = {
    financial: ['Financial Review Queue', 'Review finance records, upload memo, clear or query.'],
    nokbenefits: ['NOK Benefits Review', 'Review deceased personnel benefit claims, bank details and supporting documents.'],
    mortgage: ['Mortgage / NHF Queue', 'Review uploaded Mortgage/NHF packages.'],
    onhold: ['On Hold Cases', 'Files awaiting verification or evidence.'],
    stuck: ['Stuck / Aging Cases', 'Cases requiring attention.'],
    queried: ['Queried Cases', 'PAG query records.'],
    all: ['All PAG Records', 'All PAG records.'],
  };
  const [title, text] = copy[queue] || copy.financial;
  return <div className="mt-6 rounded-[2rem] border border-sky-100 bg-white p-6 shadow-xl"><div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between"><div><p className="text-xs font-black uppercase tracking-widest text-sky-700">Current PAG Module</p><h3 className="text-2xl font-black">{title}</h3><p className="mt-2 max-w-3xl text-slate-600">{text}</p></div><div className="rounded-2xl bg-sky-900 px-5 py-4 text-center text-white"><p className="text-xs font-black uppercase text-sky-200">Records</p><p className="text-3xl font-black">{count}</p></div></div></div>;
}

function PagMini({ label, value }: any) { return <div className="rounded-[2rem] bg-white p-5 shadow-xl"><p className="text-xs font-black uppercase tracking-widest text-sky-700">{label}</p><p className="mt-2 text-4xl font-black text-sky-950">{value}</p></div>; }
function StatusPill({ value }: any) { const v=String(value||'Pending'); const t=v.toLowerCase(); const cls=t.includes('clear')||t.includes('approve')||t.includes('complete')||t.includes('generated')||t==='live'?'bg-emerald-100 text-emerald-800':t.includes('reject')||t.includes('fail')?'bg-red-100 text-red-800':t.includes('query')||t.includes('hold')||t.includes('pending')||t.includes('review')?'bg-amber-100 text-amber-800':t.includes('not sent')||t.includes('draft')?'bg-slate-100 text-slate-600':'bg-sky-100 text-sky-800'; return <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-black ${cls}`}>{v}</span>; }
