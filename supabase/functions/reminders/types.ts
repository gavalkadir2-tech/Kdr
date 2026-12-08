// OTOMATİK KOPYA: src/lib altından scripts/copy-shared.mjs ile üretilir, elle düzenlemeyin.
export type Sex = 'disi' | 'erkek'
export type AnimalStatus = 'aktif' | 'satildi' | 'oldu'

/** Ortak alanlar: ileride bulut senkronizasyonu için UUID kimlik ve güncelleme zamanı. */
export interface Base {
  id: string
  createdAt: string
  updatedAt: string
}

export interface Animal extends Base {
  tag: string // küpe / kulak numarası
  name?: string
  breed?: string
  sex: Sex
  birthDate?: string // YYYY-MM-DD
  motherId?: string
  fatherId?: string
  birthWeight?: number
  status: AnimalStatus
  exitDate?: string // satış / ölüm tarihi
  exitReason?: string
  groupId?: string
  notes?: string
}

export interface WeightRecord extends Base {
  animalId: string
  date: string
  kg: number
}

export type HealthType = 'asi' | 'ilac' | 'veteriner' | 'tedavi'

export interface HealthEvent extends Base {
  animalId: string
  type: HealthType
  date: string
  product?: string // aşı / ilaç adı
  dose?: string
  vet?: string
  notes?: string
  milkWithdrawalDays?: number // süt yasal bekleme süresi (gün)
  meatWithdrawalDays?: number // et yasal bekleme süresi (gün)
  nextDueDate?: string // tekrar / rapel tarihi
  stockItemId?: string
  quantityUsed?: number
}

export type PregnancyResult = 'beklemede' | 'gebe' | 'bos'

export interface Breeding extends Base {
  eweId: string
  ramId?: string
  date: string // aşım / tohumlama tarihi
  method: 'dogal' | 'suni'
  pregnancyCheckDate?: string
  pregnancyResult: PregnancyResult
  lambingDate?: string
  lambCount?: number
  notes?: string
}

export type StockCategory = 'yem' | 'saman' | 'ilac' | 'malzeme'

export interface StockItem extends Base {
  name: string
  category: StockCategory
  unit: string // kg, balya, doz, adet...
  quantity: number
  minQuantity: number
  unitCost?: number // TL / birim
  dailyUsage?: number // sürünün günlük tüketimi (birim)
  notes?: string
}

export interface StockMovement extends Base {
  itemId: string
  date: string
  delta: number // + giriş, - çıkış
  note?: string
}

export type TxType = 'gelir' | 'gider'

export interface Transaction extends Base {
  date: string
  type: TxType
  category: string
  amount: number // TL
  animalId?: string // hayvan alım/satışı ise
  stockItemId?: string // stok alımı ise
  quantity?: number
  party?: string // alıcı / satıcı
  note?: string
}

export interface Pasture extends Base {
  name: string
  areaDecare?: number // dönüm
  restDays: number // önerilen dinlenme süresi (gün)
  notes?: string
}

export interface Grazing extends Base {
  pastureId: string
  groupId?: string // boşsa tüm sürü
  headCount?: number
  startDate: string
  plannedDays?: number
  endDate?: string
  notes?: string
}

export interface Group extends Base {
  name: string // ör. Gebeler, Toklular, Koçlar
  color?: string
  notes?: string
}

export interface MilkRecord extends Base {
  date: string
  liters: number
  animalId?: string // boşsa sürü/grup toplamı
  groupId?: string
  session?: 'sabah' | 'aksam' | 'gun'
}

export interface HeatRecord extends Base {
  eweId: string
  date: string
  notes?: string
}
