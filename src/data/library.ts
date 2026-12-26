import { createMap, LEVEL_SETS } from '../domain/tree.ts';
import type { Domain, Lang, SkillMap, Text } from '../domain/types.ts';
import { htmlElements } from './html-elements.ts';
import { findIn, parseLibrary } from './library-format.ts';

const FRONTEND = `
*0 HTML
  *0 Document structure; Belge yapısı; Sənəd strukturu | 1-2
  *0 Semantic HTML; Semantik HTML; Semantik HTML | 2-4 < Document structure
    ! Rewrite a news page that only uses div elements with header, nav, main, article and footer. Turn CSS off and check that the order still makes sense.;; Yalnızca div kullanan bir haber sayfasını header, nav, main, article ve footer ile yeniden yaz. CSS'i kapat ve sıranın hâlâ anlamlı olduğunu kontrol et.;; Yalnız div istifadə edən xəbər səhifəsini header, nav, main, article və footer ilə yenidən yaz. CSS-i söndür və ardıcıllığın hələ də mənalı olduğunu yoxla.
    *0 Headings and outline; Başlık hiyerarşisi; Başlıq iyerarxiyası
    *0 Landmarks; Sayfa bölgeleri; Səhifə bölgələri
    +0 Text semantics; Metin anlamı; Mətnin mənası
  *0 Links and paths; Bağlantılar ve yollar; Keçidlər və yollar | 1-2
  *0 Forms; Formlar; Formalar | 4-8 < Semantic HTML
    ! Build a sign-up form with name, email, password and a course list. It must be usable with the keyboard only and explain every mistake next to its field.;; Ad, e-posta, parola ve kurs listesi olan bir kayıt formu kur. Yalnızca klavyeyle kullanılabilsin ve her hatayı kendi alanının yanında açıklasın.;; Ad, e-poçt, parol və kurs siyahısı olan qeydiyyat forması qur. Yalnız klaviatura ilə istifadə oluna bilsin və hər səhvi öz sahəsinin yanında izah etsin.
    *0 Controls and labels; Kontroller ve etiketler; İdarəetmə və etiketlər | 1-2
    *0 Input types; Girdi türleri; Giriş növləri
    *0 Validation; Doğrulama; Yoxlama | 1-3 < Controls and labels
    *0 Submission; Gönderim; Göndərmə | 1-2 < Controls and labels
    +1 Form accessibility; Form erişilebilirliği; Formanın əlçatanlığı | 1-2 < Validation
    -2 Custom form controls; Özel form kontrolleri; Xüsusi forma elementləri | 3-5
  *0 Images and media; Görseller ve medya; Şəkillər və media | 2-3
    *0 Alternative text; Alternatif metin; Alternativ mətn
    +1 Responsive images; Duyarlı görseller; Adaptiv şəkillər | 1-2
    -1 Captions; Altyazılar; Altyazılar
  +0 Tables for data; Veri tabloları; Məlumat cədvəlləri | 1-2
  +1 Metadata and sharing; Üst veri ve paylaşım; Metaməlumat və paylaşım | 1-2
  +0 HTML elements; HTML elemanları; HTML elementləri | 6-12
  -2 Web components; Web bileşenleri; Veb komponentlər | 6-12
*0 CSS < HTML
  *0 Selectors and cascade; Seçiciler ve kaskad; Selektorlar və kaskad | 3-6
    *0 Basic selectors; Temel seçiciler; Əsas selektorlar
    *0 Specificity; Özgüllük; Spesifiklik < Basic selectors
    *0 Inheritance; Kalıtım; İrsiyyət
    +1 Relational selectors; İlişkisel seçiciler; Əlaqəli selektorlar
    +2 Cascade layers; Kaskad katmanları; Kaskad qatları
  *0 Box model; Kutu modeli; Qutu modeli | 1-3
  *0 Units and sizing; Birimler ve boyut; Vahidlər və ölçü | 1-2
  *0 Typography; Tipografi; Tipoqrafiya | 2-3
  *0 Layout; Yerleşim; Yerləşim | 8-14 < Box model
    ! Build a course page: header, sidebar, card grid and footer. Three columns on desktop, one on a phone, without fixed pixel widths.;; Bir kurs sayfası kur: üst bölüm, kenar çubuğu, kart ızgarası ve alt bölüm. Masaüstünde üç, telefonda tek sütun olsun; sabit piksel genişliği kullanma.;; Kurs səhifəsi qur: üst hissə, yan panel, kart şəbəkəsi və alt hissə. Kompüterdə üç, telefonda bir sütun olsun; sabit piksel eni istifadə etmə.
    *0 Normal flow; Normal akış; Normal axın
    *0 Flexbox | 2-4 < Normal flow
    *0 Grid | 3-5 < Flexbox
    *0 Positioning; Konumlama; Mövqeləndirmə | 1-2
    +1 Stacking context; Yığın bağlamı; Yığın konteksti < Positioning
    +2 Subgrid
  *0 Responsive design; Duyarlı tasarım; Adaptiv dizayn | 4-7 < Layout
    *0 Media queries; Medya sorguları; Media sorğuları
    *0 Fluid sizes; Akışkan boyutlar; Axıcı ölçülər
    +1 Container queries; Kapsayıcı sorguları; Konteyner sorğuları
  +1 Custom properties; Özel özellikler; Xüsusi xassələr | 1-2
  +1 Transitions and animation; Geçiş ve animasyon; Keçid və animasiya | 3-6
    *1 Transitions; Geçişler; Keçidlər
    *1 Keyframes; Anahtar kareler; Açar kadrlar
    *1 Reduced motion; Azaltılmış hareket; Azaldılmış hərəkət
    -2 Scroll-driven animation; Kaydırma animasyonu; Sürüşdürmə animasiyası
  +2 CSS architecture; CSS mimarisi; CSS arxitekturası | 3-6
  -1 Tailwind CSS | 3-6
*0 JavaScript < HTML
  *0 Language basics; Dil temelleri; Dilin əsasları | 6-12
    *0 Variables and types; Değişkenler ve tipler; Dəyişənlər və tiplər | 1-2
    *0 Conditions; Koşullar; Şərtlər
    *0 Loops; Döngüler; Dövrlər
    *0 Strings; Metinler; Sətirlər
    *0 Equality and coercion; Eşitlik ve dönüşüm; Bərabərlik və çevrilmə < Variables and types
  *0 Functions; Fonksiyonlar; Funksiyalar | 6-10 < Language basics
    ! Write a counter factory: each counter keeps its own value, has a step, and no variable is visible from outside.;; Bir sayaç üreticisi yaz: her sayaç kendi değerini tutsun, adımı olsun ve hiçbir değişken dışarıdan görünmesin.;; Sayğac yaradan funksiya yaz: hər sayğac öz dəyərini saxlasın, addımı olsun və heç bir dəyişən kənardan görünməsin.
    *0 Parameters and return; Parametre ve dönüş; Parametr və qaytarma
    *0 Scope; Kapsam; Əhatə dairəsi
    *1 Closures; Closure; Closure | 1-3 < Scope
    *1 Higher-order functions; Yüksek mertebeli fonksiyonlar; Yüksək dərəcəli funksiyalar | 1-2
    *1 this
    -2 Generators; Üreteçler; Generatorlar
  *0 Arrays and objects; Diziler ve nesneler; Massivlər və obyektlər | 5-8 < Language basics
    *0 Array methods; Dizi metotları; Massiv metodları | 2-3
    *0 Destructuring and spread; Ayrıştırma ve yayma; Destrukturizasiya və spread
    +1 Map and Set; Map ve Set; Map və Set
    *1 Immutable updates; Değişmez güncelleme; Dəyişməz yeniləmə
  *0 DOM and events; DOM ve olaylar; DOM və hadisələr | 5-9 < Functions
    *0 Selecting and changing; Seçme ve değiştirme; Seçmək və dəyişmək
    *0 Event handling; Olay işleme; Hadisələrin idarəsi
    *1 Event delegation; Olay devri; Hadisə delegasiyası < Event handling
  *1 Asynchronous JavaScript; Asenkron JavaScript; Asinxron JavaScript | 6-10 < Functions
    ! Load a list from a public API. Show loading, empty and error states, and cancel the old request when the search text changes.;; Açık bir API'den liste yükle. Yükleniyor, boş ve hata durumlarını göster; arama metni değişince eski isteği iptal et.;; Açıq API-dən siyahı yüklə. Yüklənir, boş və xəta vəziyyətlərini göstər; axtarış mətni dəyişəndə köhnə sorğunu ləğv et.
    *1 Event loop; Olay döngüsü; Hadisə dövrü | 1-2
    *1 Promises; Promise; Promise | 1-3 < Event loop
    *1 async and await; async ve await; async və await < Promises
    *1 Fetch | 1-2 < Promises
    +2 Cancellation; İptal etme; Ləğvetmə < Fetch
  *1 Modules; Modüller; Modullar | 1-2
  *1 Error handling; Hata yönetimi; Xətaların idarəsi | 1-3
  +1 Browser storage; Tarayıcı depolama; Brauzer yaddaşı | 1-3
  +2 Prototypes and classes; Prototip ve sınıflar; Prototip və siniflər | 3-5
  -3 Memory and performance; Bellek ve performans; Yaddaş və performans | 4-8
  -2 Web Workers | 2-4
*0 Tools; Araçlar; Alətlər
  *0 Git | 4-8
    *0 Commits and history; Commit ve geçmiş; Commit və tarixçə
    *0 Branches; Dallar; Budaqlar < Commits and history
    *1 Pull requests; Pull request; Pull request < Branches
    +1 Resolving conflicts; Çakışma çözme; Konfliktlərin həlli < Branches
    -2 Rebase
  *0 Browser DevTools; Geliştirici araçları; Tərtibatçı alətləri | 2-4
  *1 Package managers; Paket yöneticileri; Paket menecerləri | 1-2
  +1 Vite | 1-3 < Package managers
  +1 Linting and formatting; Kod denetimi ve biçim; Kod yoxlaması və format | 1-2
*1 TypeScript < JavaScript
  *1 Basic types; Temel tipler; Əsas tiplər | 2-4
  *1 Unions and narrowing; Birleşim ve daraltma; Birləşmə və daraltma | 2-4 < Basic types
  *1 Interfaces and aliases; Arayüz ve takma ad; İnterfeys və ləqəb | 1-2 < Basic types
  *1 Generics; Generics; Generics | 3-6 < Interfaces and aliases
  +2 Utility types; Yardımcı tipler; Köməkçi tiplər | 1-3 < Generics
  -3 Conditional and mapped types; Koşullu ve eşlenmiş tipler; Şərti və xəritələnmiş tiplər | 4-8 < Generics
  +2 Runtime validation; Çalışma anı doğrulama; İcra vaxtı yoxlama | 1-3
*1 React < JavaScript
  *1 Components and JSX; Bileşenler ve JSX; Komponentlər və JSX | 3-5
  *1 Props and composition; Props ve birleştirme; Props və kompozisiya | 2-4 < Components and JSX
  *1 State; State; State | 4-7 < Props and composition
    ! Build a shopping list with add, edit, filter and undo. Keep only what cannot be calculated in state.;; Ekleme, düzenleme, filtreleme ve geri alma olan bir alışveriş listesi kur. State içinde yalnızca hesaplanamayan şeyleri tut.;; Əlavə etmə, redaktə, filtr və geri qaytarma olan alış-veriş siyahısı qur. State-də yalnız hesablana bilməyənləri saxla.
    *1 Local state; Yerel state; Lokal state
    *1 Lifting state up; State'i yukarı taşıma; State-i yuxarı daşımaq < Local state
    *1 Derived values; Türetilmiş değerler; Törəmə dəyərlər < Local state
    +2 Reducers; Reducer; Reducer < Local state
  *1 Lists and keys; Listeler ve key; Siyahılar və key < Components and JSX
  *1 Forms in React; React'te formlar; React-də formalar | 2-4 < State
  *1 Hooks | 6-10 < State
    *1 useEffect | 2-4
    *1 useRef
    *2 Custom hooks; Özel hook; Xüsusi hook | 1-3
    +2 useMemo and useCallback; useMemo ve useCallback; useMemo və useCallback
  *2 Data fetching; Veri çekme; Məlumatın alınması | 3-6 < Hooks
  *2 Routing; Yönlendirme; Marşrutlaşdırma | 2-4 < Hooks
  *2 Global state; Global state; Qlobal state | 3-5 < Hooks
  +2 Error boundaries; Hata sınırları; Xəta sərhədləri | 1-2
  +3 Rendering performance; Çizim performansı; Render performansı | 3-6 < Hooks
  -3 Server components; Sunucu bileşenleri; Server komponentləri | 4-8
*1 Quality; Kalite; Keyfiyyət < JavaScript
  *1 Accessibility; Erişilebilirlik; Əlçatanlıq | 5-9
    ! Use one page you built for ten minutes with the keyboard only, then with a screen reader. Fix the three worst problems.;; Kendi yaptığın bir sayfayı on dakika yalnızca klavyeyle, sonra ekran okuyucuyla kullan. En kötü üç sorunu düzelt.;; Özün qurduğun səhifəni on dəqiqə yalnız klaviatura ilə, sonra ekran oxuyucu ilə istifadə et. Ən pis üç problemi düzəlt.
    *1 Keyboard use; Klavye kullanımı; Klaviatura ilə istifadə
    *1 Contrast and colour; Kontrast ve renk; Kontrast və rəng
    *1 Focus management; Odak yönetimi; Fokusun idarəsi < Keyboard use
    +2 ARIA | 2-3
  *2 Testing; Test; Test | 6-10
    *2 Unit tests; Birim testleri; Vahid testləri
    *2 Component tests; Bileşen testleri; Komponent testləri < Unit tests
    +2 End-to-end tests; Uçtan uca testler; Başdan-başa testlər < Component tests
  *2 Web performance; Web performansı; Veb performansı | 4-8
    *2 Core Web Vitals
    *2 Loading strategy; Yükleme stratejisi; Yükləmə strategiyası
    +2 Bundle size; Paket boyutu; Paketin ölçüsü
  *2 Web security; Web güvenliği; Veb təhlükəsizliyi | 3-5
    *2 XSS
    *2 CORS
    +2 Content Security Policy
  +2 Deployment; Yayına alma; Yayımlama | 2-4
  +3 Frontend architecture; Frontend mimarisi; Frontend arxitekturası | 8-15`;

const PYTHON = `
*0 Python basics; Python temelleri; Python əsasları
  *0 Variables and types; Değişkenler ve tipler; Dəyişənlər və tiplər | 1-2
  *0 Conditions and loops; Koşul ve döngüler; Şərt və dövrlər | 2-4 < Variables and types
  *0 Functions; Fonksiyonlar; Funksiyalar | 3-5 < Conditions and loops
    ! Write a function that reads a text and returns its ten most frequent words. Ignore case and punctuation.;; Bir metni okuyup en sık geçen on kelimeyi döndüren bir fonksiyon yaz. Büyük-küçük harfi ve noktalamayı yok say.;; Mətni oxuyub ən çox keçən on sözü qaytaran funksiya yaz. Böyük-kiçik hərfi və durğu işarələrini nəzərə alma.
  *0 Collections; Koleksiyonlar; Kolleksiyalar | 3-5 < Conditions and loops
    *0 Lists and tuples; Liste ve demet; Siyahı və kortej
    *0 Dictionaries and sets; Sözlük ve küme; Lüğət və çoxluq
    +1 Comprehensions; Comprehension; Comprehension
  *0 Files and errors; Dosyalar ve hatalar; Fayllar və xətalar | 2-3 < Functions
  *1 Classes; Sınıflar; Siniflər | 3-6 < Functions
  *1 Modules and environments; Modül ve sanal ortam; Modul və virtual mühit | 1-3
  +1 Testing with pytest; pytest ile test; pytest ilə test | 2-4
  +2 Iterators and generators; Yineleyici ve üreteç; İterator və generator | 2-3
  -2 Concurrency; Eşzamanlılık; Paralellik | 4-8
*0 Mathematics; Matematik; Riyaziyyat
  *0 Linear algebra; Doğrusal cebir; Xətti cəbr | 10-20
    *0 Vectors; Vektörler; Vektorlar
    *0 Matrices; Matrisler; Matrislər < Vectors
    +2 Eigenvalues; Özdeğerler; Məxsusi ədədlər < Matrices
  *1 Calculus; Kalkülüs; Riyazi analiz | 10-20
    *1 Derivatives; Türev; Törəmə
    *1 Partial derivatives; Kısmi türev; Xüsusi törəmə < Derivatives
    *1 Chain rule; Zincir kuralı; Zəncir qaydası < Derivatives
  *0 Probability; Olasılık; Ehtimal | 8-15
    *0 Conditional probability; Koşullu olasılık; Şərti ehtimal
    *1 Distributions; Dağılımlar; Paylanmalar
    *1 Bayes' theorem; Bayes teoremi; Bayes teoremi < Conditional probability
  *1 Statistics; İstatistik; Statistika | 8-14 < Probability
*0 Working with data; Veriyle çalışma; Verilənlərlə iş < Python basics
  *0 NumPy | 4-7
  *0 pandas | 6-12 < NumPy
    ! Take a public data set with missing values. Clean it, answer three questions with it, and write down every decision you made.;; Eksik değerleri olan açık bir veri seti al. Temizle, onunla üç soruya cevap ver ve aldığın her kararı yaz.;; Boş dəyərləri olan açıq verilənlər toplusu götür. Təmizlə, onunla üç suala cavab ver və hər qərarını yaz.
  *0 Visualisation; Görselleştirme; Vizuallaşdırma | 3-6 < pandas
  *1 Data cleaning; Veri temizleme; Verilənlərin təmizlənməsi | 4-8 < pandas
  +1 SQL | 6-12
  +1 Feature engineering; Özellik mühendisliği; Əlamət mühəndisliyi | 4-8 < Data cleaning
*1 Machine learning; Makine öğrenmesi; Maşın öyrənməsi < Working with data + Mathematics
  *1 Problem framing; Problemi tanımlama; Problemin qoyuluşu | 1-3
  *1 Train and test split; Eğitim-test ayrımı; Öyrətmə-test bölgüsü | 1-2 < Problem framing
  *1 Linear regression; Doğrusal regresyon; Xətti reqressiya | 3-5 < Train and test split
  *1 Classification; Sınıflandırma; Təsnifat | 6-10 < Linear regression
    *1 Logistic regression; Lojistik regresyon; Logistik reqressiya
    *1 Decision trees; Karar ağaçları; Qərar ağacları
    *1 Ensembles; Topluluk yöntemleri; Ansambl üsulları < Decision trees
    -2 Support vector machines; Destek vektör makineleri; Dayaq vektor maşınları
  *1 Evaluation; Değerlendirme; Qiymətləndirmə | 3-5 < Classification
  *1 Overfitting and regularisation; Aşırı öğrenme ve düzenlileştirme; Həddən artıq uyğunlaşma | 2-4 < Linear regression
  +1 Clustering; Kümeleme; Klasterləşdirmə | 2-4
  +2 Dimensionality reduction; Boyut indirgeme; Ölçünün azaldılması | 2-4
*2 Deep learning; Derin öğrenme; Dərin öyrənmə < Machine learning
  *2 Neural networks; Sinir ağları; Neyron şəbəkələri | 5-9
  *2 Backpropagation; Geri yayılım; Geriyə yayılma | 3-6 < Neural networks
    ! Implement a two-layer network with NumPy only and train it on XOR. Compare your gradients with numerical ones.;; Yalnızca NumPy ile iki katmanlı bir ağ yaz ve XOR üzerinde eğit. Gradyanlarını sayısal gradyanla karşılaştır.;; Yalnız NumPy ilə iki qatlı şəbəkə yaz və XOR üzərində öyrət. Qradientlərini ədədi qradientlərlə müqayisə et.
  *2 PyTorch | 8-15 < Neural networks
  *2 Convolutional networks; Evrişimli ağlar; Konvolyusiya şəbəkələri | 5-9 < PyTorch
  *2 Attention and transformers; Dikkat ve transformer; Diqqət və transformer | 8-14 < PyTorch
  +3 Training at scale; Büyük ölçekte eğitim; Böyük miqyasda öyrətmə | 10-20
*2 Applied AI; Uygulamalı yapay zekâ; Tətbiqi süni intellekt < Machine learning
  *2 Language model APIs; Dil modeli API'leri; Dil modeli API-ləri | 3-6
  *2 Embeddings and search; Gömme ve arama; Embedding və axtarış | 3-6
  *2 Retrieval-augmented generation; Getirme destekli üretim (RAG); Axtarışla dəstəklənən generasiya (RAG) | 6-10 < Embeddings and search
  +2 Fine-tuning; İnce ayar; Dəqiq tənzimləmə | 6-12
  *2 Measuring quality; Kaliteyi ölçme; Keyfiyyətin ölçülməsi | 4-8
  *2 Responsible AI; Sorumlu yapay zekâ; Məsuliyyətli süni intellekt | 3-5
*2 Production; Üretim ortamı; İstehsal mühiti < Machine learning
  *2 Model as a service; Modeli servis etmek; Modelin servis edilməsi | 4-7
  +2 Experiment tracking; Deney takibi; Təcrübələrin izlənməsi | 2-3
  +3 Monitoring and drift; İzleme ve kayma; Monitorinq və sürüşmə | 3-6
  +2 Containers; Konteynerler; Konteynerlər | 3-6`;

const ENGLISH = `
*0 Grammar; Dil bilgisi; Qrammatika
  *0 Present tenses; Şimdiki ve geniş zaman; İndiki zamanlar | 6-10
    *0 to be
    *0 Present Simple < to be
    *0 Present Continuous < Present Simple
    *2 Present Perfect | 3-5 < Present Simple
    *2 Present Perfect Continuous | 2-3 < Present Perfect
  *1 Past tenses; Geçmiş zamanlar; Keçmiş zamanlar | 6-10 < Present tenses
    *1 Past Simple | 2-4
    *1 Irregular verbs; Düzensiz fiiller; Düzənsiz feillər | 4-8 < Past Simple
    *1 Past Continuous < Past Simple
    *2 Past Perfect < Past Simple
  *1 Future forms; Gelecek zaman yapıları; Gələcək zaman formaları | 3-6 < Present tenses
    *1 going to
    *1 will
    +3 Future Perfect
  *0 Articles; Artikeller; Artikllər | 2-6
  *0 Plurals and quantity; Çoğul ve miktar; Cəm və miqdar | 2-3
  *0 Prepositions; Edatlar; Ön sözlər | 3-8
  *1 Comparison; Karşılaştırma; Müqayisə | 1-3
  *1 Modal verbs; Modal fiiller; Modal feillər | 4-8
  *2 Conditionals; Koşul cümleleri; Şərt cümlələri | 4-8
    *1 Zero and first; Sıfırıncı ve birinci tip; Sıfırıncı və birinci tip
    *2 Second; İkinci tip; İkinci tip < Zero and first
    *3 Third and mixed; Üçüncü ve karışık tip; Üçüncü və qarışıq tip < Second
  *2 Passive voice; Edilgen çatı; Məchul növ | 2-4
  *2 Relative clauses; Sıfat cümlecikleri; Təyin budaq cümlələri | 2-5
  *3 Reported speech; Dolaylı anlatım; Vasitəli nitq | 2-4
  *3 Gerunds and infinitives; İsim-fiil ve mastar; Gerund və məsdər | 3-5
  +4 Inversion and emphasis; Devrik yapı ve vurgu; İnversiya və vurğu | 3-5
  +4 Subjunctive and unreal forms; Dilek kipi ve gerçek dışı yapılar; Arzu forması və qeyri-real strukturlar | 2-4
*0 Vocabulary; Kelime bilgisi; Söz ehtiyatı
  *0 First 500 words; İlk 500 kelime; İlk 500 söz | 15-25
  *1 Everyday topics; Günlük konular; Gündəlik mövzular | 20-35 < First 500 words
    *0 Family and home; Aile ve ev; Ailə və ev
    *1 Food and shopping; Yemek ve alışveriş; Yemək və alış-veriş
    *1 Travel; Seyahat; Səyahət
    *1 Work and study; İş ve eğitim; İş və təhsil
    *1 Health; Sağlık; Sağlamlıq
  *2 Phrasal verbs; Öbek fiiller; Frazal feillər | 15-30
  *2 Collocations; Eşdizimler; Söz birləşmələri | 15-30
  *3 Word formation; Kelime türetme; Söz yaradıcılığı | 6-10
  *4 Academic vocabulary; Akademik kelimeler; Akademik söz ehtiyatı | 25-45
  +4 Idioms; Deyimler; İdiomlar | 10-20
  +5 Register and nuance; Üslup ve anlam incelikleri; Üslub və məna incəlikləri | 20-40
*0 Pronunciation; Telaffuz; Tələffüz
  *0 Sounds and phonetic symbols; Sesler ve fonetik işaretler; Səslər və fonetik işarələr | 3-6
  *1 Word stress; Kelime vurgusu; Söz vurğusu | 2-4
  *2 Sentence rhythm; Cümle ritmi; Cümlə ritmi | 3-6 < Word stress
  +3 Connected speech; Bağlı konuşma; Bağlı nitq | 4-8 < Sentence rhythm
  -4 Regional accents; Bölgesel aksanlar; Regional aksentlər | 5-10
*0 Listening; Dinleme; Dinləmə
  *0 Slow, clear speech; Yavaş ve net konuşma; Yavaş və aydın nitq | 8-15
  *1 Short conversations; Kısa sohbetler; Qısa söhbətlər | 10-20 < Slow, clear speech
  *2 Podcasts for learners; Öğrenciler için podcast; Öyrənənlər üçün podkast | 15-30
  *3 Films and series; Film ve dizi; Film və serial | 30-60
  *4 Lectures; Dersler ve konferanslar; Mühazirələr | 20-40
*0 Speaking; Konuşma; Danışıq
  *0 Introducing yourself; Kendini tanıtma; Özünü təqdim etmə | 1-3
    ! Record one minute about yourself without reading. Listen to it, note three things to improve, and record it again.;; Okumadan kendini anlatan bir dakikalık kayıt yap. Dinle, düzelteceğin üç şeyi yaz ve yeniden kaydet.;; Oxumadan özünü bir dəqiqə danışıb səsini yaz. Dinlə, düzəldəcəyin üç şeyi qeyd et və yenidən yaz.
  *1 Everyday situations; Günlük durumlar; Gündəlik situasiyalar | 10-20
  *2 Telling a story; Hikâye anlatma; Hekayə danışmaq | 8-15
  *3 Giving opinions; Fikir belirtme; Fikir bildirmək | 10-20
  *4 Presentations; Sunum yapma; Təqdimat etmək | 8-15
  *5 Debate and negotiation; Tartışma ve müzakere; Debat və danışıqlar | 15-30
*0 Reading; Okuma; Oxu
  *0 Signs and short messages; Tabela ve kısa mesaj; Lövhə və qısa mesajlar | 3-5
  *1 Graded readers; Seviyeli kitaplar; Səviyyəli kitablar | 15-30
  *2 News articles; Haber metinleri; Xəbər məqalələri | 15-30
  *3 Novels; Romanlar; Romanlar | 30-60
  *4 Academic texts; Akademik metinler; Akademik mətnlər | 25-50
*0 Writing; Yazma; Yazı
  *0 Simple sentences; Basit cümleler; Sadə cümlələr | 3-6
  *1 Messages and emails; Mesaj ve e-posta; Mesaj və e-məktub | 4-8 < Simple sentences
  *2 Paragraphs; Paragraf; Abzas | 5-10 < Messages and emails
  *3 Essays; Kompozisyon; Esse | 10-20 < Paragraphs
    ! Write 250 words for and against remote study. Give each paragraph one idea, then cut every sentence that adds nothing.;; Uzaktan eğitimin lehinde ve aleyhinde 250 kelime yaz. Her paragrafta tek fikir olsun, sonra bir şey katmayan cümleleri sil.;; Distant təhsilin lehinə və əleyhinə 250 söz yaz. Hər abzasda bir fikir olsun, sonra heç nə əlavə etməyən cümlələri sil.
  *4 Reports and summaries; Rapor ve özet; Hesabat və xülasə | 8-15
  *5 Style and precision; Üslup ve kesinlik; Üslub və dəqiqlik | 20-40`;

const GUITAR = `
*0 First steps; İlk adımlar; İlk addımlar
  *0 Tuning; Akort etme; Kökləmə | 0.5-1
  *0 Posture and hand position; Oturuş ve el pozisyonu; Oturuş və əl mövqeyi | 1-2
  *0 Holding the pick; Pena tutuşu; Mediatorun tutulması | 1-2
  *0 Clean single notes; Temiz tek notalar; Təmiz tək notlar | 3-6 < Posture and hand position
*0 Chords; Akorlar; Akkordlar < First steps
  *0 Open chords; Açık akorlar; Açıq akkordlar | 8-15
    *0 Em, Am, Dm
    *0 E, A, D < Em, Am, Dm
    *0 C, G < E, A, D
    *1 F, B7 < C, G
  *0 Chord changes; Akor geçişleri; Akkord keçidləri | 10-20 < Open chords
    ! Set a metronome to 60 and change between G and C every four beats for three minutes. Raise it by 5 only when every string rings.;; Metronomu 60'a ayarla ve üç dakika boyunca her dört vuruşta G ile C arasında geç. Yalnızca bütün teller net çınlayınca 5 artır.;; Metronomu 60-a qur və üç dəqiqə hər dörd vuruşda G ilə C arasında keç. Yalnız bütün simlər aydın səslənəndə 5 artır.
  *1 Barre chords; Bare akorlar; Barre akkordlar | 15-30 < Chord changes
  +1 Power chords; Power akorlar; Power akkordlar | 3-6
  +2 Seventh chords; Yedili akorlar; Septakkordlar | 6-12 < Barre chords
  -3 Extended chords; Genişletilmiş akorlar; Genişləndirilmiş akkordlar | 10-20 < Seventh chords
*0 Rhythm; Ritim; Ritm
  *0 Counting and metronome; Sayma ve metronom; Sayma və metronom | 2-4
  *0 Strumming patterns; Vuruş kalıpları; Vuruş nümunələri | 6-12 < Counting and metronome
  *1 Muting; Susturma; Səsi boğmaq | 3-6
  *1 Syncopation; Senkop; Sinkopa | 5-10 < Strumming patterns
  +2 Odd time signatures; Aksak ölçüler; Qeyri-adi ölçülər | 6-12
*1 Technique; Teknik; Texnika < First steps
  *1 Alternate picking; Alternatif pena; Növbəli mediator | 8-15
  *1 Hammer-ons and pull-offs; Çekiç ve çekme; Hammer-on və pull-off | 4-8
  *1 Slides; Kaydırma; Sürüşdürmə | 2-4
  *2 Bends and vibrato; Bend ve vibrato; Bend və vibrato | 10-20
  +1 Fingerpicking; Parmak tekniği; Barmaq texnikası | 12-25
  -3 Sweep picking; Süpürme pena; Sweep texnikası | 20-40
*1 Scales and theory; Gamlar ve teori; Qammalar və nəzəriyyə
  *1 Minor pentatonic; Minör pentatonik; Minor pentatonika | 6-12
  *1 Major scale; Majör gam; Major qamma | 6-12
  *1 Intervals; Aralıklar; İntervallar | 3-6
  *2 Keys and progressions; Tonlar ve ilerleyişler; Tonallıq və ardıcıllıq | 6-10 < Major scale + Intervals
  +3 Modes; Modlar; Ladlar | 15-30 < Keys and progressions
*0 Ear and notation; Kulak ve notasyon; Qulaq və notasiya
  *0 Reading tablature; Tablatür okuma; Tabulatura oxumaq | 1-2
  +2 Reading music; Nota okuma; Not oxumaq | 15-30
  *1 Playing by ear; Kulaktan çalma; Qulaqla ifa | 15-30
*1 Making music; Müzik yapma; Musiqi yaratmaq < Chords + Rhythm
  *0 First full song; İlk tam şarkı; İlk tam mahnı | 5-10
  *1 Repertoire of five songs; Beş şarkılık repertuvar; Beş mahnılıq repertuar | 20-35 < First full song
  *2 Improvising; Doğaçlama; İmprovizasiya | 20-40
  *2 Playing with others; Başkalarıyla çalma; Başqaları ilə ifa | 10-20
  +3 Writing songs; Beste yapma; Mahnı bəstələmək | 20-40`;

const DRAWING = `
*0 Line and control; Çizgi ve kontrol; Xətt və nəzarət
  *0 Loose hand, straight lines; Rahat el, düz çizgi; Rahat əl, düz xətt | 2-4
  *0 Ellipses and curves; Elips ve eğriler; Ellips və əyrilər | 2-4
  *0 Line weight; Çizgi kalınlığı; Xəttin qalınlığı | 1-3
*0 Seeing; Görme; Görmə
  *0 Proportions and measuring; Oran ve ölçme; Nisbət və ölçmə | 5-10
    ! Draw your own hand three times: first from memory, then by looking, then by measuring. Write down what changed.;; Kendi elini üç kez çiz: önce ezberden, sonra bakarak, sonra ölçerek. Neyin değiştiğini yaz.;; Öz əlini üç dəfə çək: əvvəl yaddaşdan, sonra baxaraq, sonra ölçərək. Nəyin dəyişdiyini yaz.
  *0 Negative space; Negatif alan; Neqativ sahə | 2-4
  *0 Shapes and simplifying; Şekil ve sadeleştirme; Fiqur və sadələşdirmə | 3-6
*0 Form; Hacim; Həcm < Line and control
  *0 Boxes, cylinders, spheres; Kutu, silindir, küre; Qutu, silindr, kürə | 6-12
  *1 Combining forms; Hacimleri birleştirme; Həcmlərin birləşdirilməsi | 6-12 < Boxes, cylinders, spheres
*1 Perspective; Perspektif; Perspektiv < Form
  *1 Horizon and one point; Ufuk ve tek nokta; Üfüq və bir nöqtə | 4-8
  *1 Two points; İki nokta; İki nöqtə | 5-10 < Horizon and one point
  +2 Three points; Üç nokta; Üç nöqtə | 5-10 < Two points
*1 Light and value; Işık ve ton; İşıq və ton < Form
  *0 Value scale; Ton skalası; Ton şkalası | 1-3
  *1 Shading forms; Hacim gölgeleme; Həcmin kölgələnməsi | 6-12 < Value scale
  *1 Cast shadows; Düşen gölge; Düşən kölgə | 4-8 < Shading forms
  +2 Materials and texture; Malzeme ve doku; Material və faktura | 8-15
*1 Figure; Figür; Fiqur < Seeing
  *1 Gesture; Jest çizimi; Jest rəsmi | 10-20
  *1 Body proportions; Vücut oranları; Bədən nisbətləri | 6-12
  *2 Anatomy; Anatomi; Anatomiya | 30-60 < Body proportions
  *3 Figures from imagination; Hayalden figür; Təxəyyüldən fiqur | 30-60 < Anatomy
  *2 Hands and feet; El ve ayak; Əl və ayaq | 15-30
  *1 Heads and faces; Baş ve yüz; Baş və üz | 15-30
*2 Composition; Kompozisyon; Kompozisiya
  *1 Thumbnails; Küçük taslaklar; Kiçik eskizlər | 3-6
  *2 Focus and balance; Odak ve denge; Fokus və tarazlıq | 5-10
  +2 Telling a story; Hikâye anlatma; Hekayə danışmaq | 8-15
  +3 A series in one style; Tek üslupta bir seri; Bir üslubda seriya | 20-40
*2 Colour; Renk; Rəng
  *1 Hue, value, saturation; Ton, değer, doygunluk; Çalar, ton, doyğunluq | 3-6
  *2 Colour harmony; Renk uyumu; Rəng uyğunluğu | 5-10 < Hue, value, saturation
  *2 Colour of light; Işığın rengi; İşığın rəngi | 6-12
-1 Digital tools; Dijital araçlar; Rəqəmsal alətlər
  *1 Layers and brushes; Katman ve fırçalar; Qatlar və fırçalar | 3-6
  +2 Digital painting; Dijital boyama; Rəqəmsal rəngləmə | 15-30`;

export interface LibraryEntry { id: string; title: Text; domain: Domain; levels: Text[]; source: string; match: RegExp }
export const LIBRARY: LibraryEntry[] = [
  { id: 'frontend', title: { en: 'Frontend development', tr: 'Frontend geliştirme', az: 'Frontend inkişafı' }, domain: 'web', levels: LEVEL_SETS.general, source: FRONTEND, match: /front.?end|html|css|javascript|react|web/i },
  { id: 'python', title: { en: 'Python and AI', tr: 'Python ve yapay zekâ', az: 'Python və süni intellekt' }, domain: 'code', levels: LEVEL_SETS.general, source: PYTHON, match: /python|machine learning|makine öğren|maşın öyrən|yapay zek|süni intellekt|data science|veri bilimi/i },
  { id: 'english', title: { en: 'English', tr: 'İngilizce', az: 'İngilis dili' }, domain: 'language', levels: LEVEL_SETS.cefr, source: ENGLISH, match: /english|ingiliz|İngiliz|ielts|toefl/i },
  { id: 'guitar', title: { en: 'Guitar', tr: 'Gitar', az: 'Gitara' }, domain: 'music', levels: LEVEL_SETS.general, source: GUITAR, match: /guitar|gitar/i },
  { id: 'drawing', title: { en: 'Drawing', tr: 'Çizim', az: 'Rəsm' }, domain: 'art', levels: LEVEL_SETS.general, source: DRAWING, match: /draw|çizim|resim|rəsm|sketch/i },
];

export function fromLibrary(id: string, lang: Lang, extra: { goal?: string; known?: string; weeklyHours?: number } = {}): SkillMap {
  const entry = LIBRARY.find((e) => e.id === id);
  if (!entry) throw new Error(`Unknown library map: ${id}`);
  const proposals = parseLibrary(entry.source);
  if (id === 'frontend') findIn(proposals, 'HTML elements')!.children = htmlElements();
  return createMap({ title: entry.title, levels: entry.levels, domain: entry.domain, lang, source: 'library', ...extra }, proposals);
}
