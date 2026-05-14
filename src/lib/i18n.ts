
export type Language = 'en' | 'es' | 'fr' | 'de' | 'zh' | 'hi' | 'ar' | 'bn' | 'pt' | 'ru' | 'ja' | 'ko';

export interface Translations {
  settings_title: string;
  appearance: string;
  language: string;
  identity: string;
  compliance: string;
  critical: string;
  data_saver: string;
  delete_account: string;
  logout: string;
  home: string;
  explore: string;
  inbox: string;
  profile: string;
  new_post: string;
  dual_record: string;
}

export const languages: { code: Language; name: string; native: string }[] = [
  { code: 'en', name: 'English', native: 'English' },
  { code: 'bn', name: 'Bengali', native: 'বাংলা' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी' },
  { code: 'es', name: 'Spanish', native: 'Español' },
  { code: 'ar', name: 'Arabic', native: 'العربية' },
  { code: 'zh', name: 'Chinese', native: '中文' },
  { code: 'pt', name: 'Portuguese', native: 'Português' },
  { code: 'fr', name: 'French', native: 'Français' },
  { code: 'ru', name: 'Russian', native: 'Русский' },
  { code: 'ja', name: 'Japanese', native: '日本語' },
  { code: 'ko', name: 'Korean', native: '한국어' },
  { code: 'de', name: 'German', native: 'Deutsch' },
];

export const translations: Record<Language, Translations> = {
  en: {
    settings_title: 'Protocol Settings',
    appearance: 'Interface Appearance',
    language: 'Linguistic Configuration',
    identity: 'Identity Management',
    compliance: 'Compliance & Privacy',
    critical: 'Critical Operations',
    data_saver: 'Advanced Data Saver',
    delete_account: 'Self-Destruct Account',
    logout: 'Terminate Session',
    home: 'Home',
    explore: 'Explore',
    inbox: 'Inbox',
    profile: 'Profile',
    new_post: 'New Node',
    dual_record: 'Dual Recording',
  },
  bn: {
    settings_title: 'প্রোটোকল সেটিংস',
    appearance: 'ইন্টারফেস উপস্থিতি',
    language: 'ভাষার কনফিগারেশন',
    identity: 'পরিচয় ব্যবস্থাপনা',
    compliance: 'গোপনীয়তা নীতি',
    critical: 'গুরুত্বপূর্ণ অপারেশন',
    data_saver: 'ডেটা সেভার মোড',
    delete_account: 'অ্যাকাউন্ট মুছে ফেলুন',
    logout: 'সেশন শেষ করুন',
    home: 'হোম',
    explore: 'এক্সপ্লোর',
    inbox: 'ইনবক্স',
    profile: 'প্রোফাইল',
    new_post: 'নতুন পোস্ট',
    dual_record: 'ডুয়াল রেকর্ডিং',
  },
  es: {
    settings_title: 'Ajustes del Protocolo',
    appearance: 'Apariencia de la Interfaz',
    language: 'Configuración Lingüística',
    identity: 'Gestión de Identidad',
    compliance: 'Cumplimiento y Privacidad',
    critical: 'Operaciones Críticas',
    data_saver: 'Ahorro de Datos Avanzado',
    delete_account: 'Auto-destruir Cuenta',
    logout: 'Terminar Sesión',
    home: 'Inicio',
    explore: 'Explorar',
    inbox: 'Bandeja',
    profile: 'Perfil',
    new_post: 'Nuevo Nodo',
    dual_record: 'Grabación Dual',
  },
  // Simplified other languages for brevity, full support can be scaled easily
  fr: { settings_title: 'Paramètres du protocole', appearance: 'Apparence', language: 'Configuration linguistique', identity: 'Identité', compliance: 'Confidentialité', critical: 'Opérations critiques', data_saver: 'Économiseur de données', delete_account: 'Supprimer le compte', logout: 'Quitter', home: 'Accueil', explore: 'Explorer', inbox: 'Boîte', profile: 'Profil', new_post: 'Nouveau', dual_record: 'Enregistrement double' },
  de: { settings_title: 'Protokoll-Einstellungen', appearance: 'Erscheinungsbild', language: 'Sprachkonfiguration', identity: 'Identität', compliance: 'Datenschutz', critical: 'Kritische Operationen', data_saver: 'Datensparmodus', delete_account: 'Konto löschen', logout: 'Abmelden', home: 'Start', explore: 'Entdecken', inbox: 'Postfach', profile: 'Profil', new_post: 'Neu', dual_record: 'Duale Aufnahme' },
  zh: { settings_title: '协议设置', appearance: '界面外观', language: '语言配置', identity: '身份管理', compliance: '合规与隐私', critical: '关键操作', data_saver: '高级数据节省', delete_account: '自毁账户', logout: '终止会话', home: '首页', explore: '探索', inbox: '收件箱', profile: '个人资料', new_post: '新节点', dual_record: '双路录制' },
  hi: { settings_title: 'प्रोटोकॉल सेटिंग्स', appearance: 'इंटरफ़ेस दिखावट', language: 'भाषाई विन्यास', identity: 'पहचान प्रबंधन', compliance: 'अनुपालन और गोपनीयता', critical: 'महत्वपूर्ण ऑपरेशंस', data_saver: 'डेटा सावर मोड', delete_account: 'खाता हटाएँ', logout: 'सत्र समाप्त करें', home: 'होम', explore: 'एक्सप्लोर', inbox: 'इनबॉक्स', profile: 'प्रोफ़ाइल', new_post: 'नया पोस्ट', dual_record: 'डुअल रिकॉर्डिंग' },
  ar: { settings_title: 'إعدادات البروتوكول', appearance: 'مظهر الواجهة', language: 'التكوين اللغوي', identity: 'إدارة الهوية', compliance: 'الامتثال والخصوصية', critical: 'عمليات حرجة', data_saver: 'توفير بيانات متقدم', delete_account: 'تدمير الحساب', logout: 'إنهاء الجلسة', home: 'الرئيسية', explore: 'استكشاف', inbox: 'بريد', profile: 'الملف', new_post: 'عقدة جديدة', dual_record: 'تسجيل مزدوج' },
  pt: { settings_title: 'Ajustes do Protocolo', appearance: 'Aparência', language: 'Configuração Linguística', identity: 'Identidade', compliance: 'Privacidade', critical: 'Operações Críticas', data_saver: 'Economia de Dados', delete_account: 'Excluir Conta', logout: 'Sair', home: 'Início', explore: 'Explorar', inbox: 'Entrada', profile: 'Perfil', new_post: 'Novo', dual_record: 'Gravação Dupla' },
  ru: { settings_title: 'Настройки протокола', appearance: 'Внешний вид', language: 'Языковые настройки', identity: 'Управление ID', compliance: 'Конфиденциальность', critical: 'Критические операции', data_saver: 'Экономия трафика', delete_account: 'Удалить аккаунт', logout: 'Выйти', home: 'Главная', explore: 'Поиск', inbox: 'Входящие', profile: 'Профиль', new_post: 'Новый узел', dual_record: 'Двойная запись' },
  ja: { settings_title: 'プロトコル設定', appearance: '外観', language: '言語設定', identity: '本人確認管理', compliance: 'コンプライアンス', critical: '重要操作', data_saver: 'データセーバー', delete_account: 'アカウント削除', logout: 'ログアウト', home: 'ホーム', explore: '探索', inbox: '受信箱', profile: 'プロフィール', new_post: '新規ノード', dual_record: 'デュアル録画' },
  ko: { settings_title: '프로토콜 설정', appearance: '인터페이스 모양', language: '언어 설정', identity: 'ID 관리', compliance: '규정 준수', critical: '중요 작업', data_saver: '데이터 세이버', delete_account: '계정 삭제', logout: '로그아웃', home: '홈', explore: '탐색', inbox: '수신함', profile: '프로필', new_post: '새 노드', dual_record: '듀얼 녹화' },
};
