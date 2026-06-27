# Defterdar ERP — Görevler

## Faz 1: Temel Altyapı (Şu an başlıyoruz)

- [ ] 1. Mod sistemi DB altyapısı (kullanıcı başına dernek/ticari mod, aktif modüller JSON)
- [ ] 2. Ayarlar modalına mod seçici (Dernek Modu / Ticari Mod)
- [ ] 3. Menü maskesi: mod seçilince sidebar otomatik adapte olur
- [ ] 4. Admin paneline Feature Flags matrisi (modül aç/kapat per kullanıcı)
- [ ] 5. Admin sektör şablonları (Dernek, E-Ticaret, Temel Muhasebe)
- [ ] 6. Cari Hesaplar modülü — tek tablo, mod'a göre maskeleme (Müşteri↔Bağışçı)

## Faz 2: Operasyonel Modüller

- [ ] 7. Ürün/Stok modülü temel (barkod, SKU, adet, fiyat, KDV)
- [ ] 8. Varyant tasarımcısı (renk/beden matrisi → SKU otomatik)
- [ ] 9. Çoklu depo ve depolar arası transfer
- [ ] 10. Kritik stok uyarısı ve satın alma önerileri
- [ ] 11. Satış akışı: Teklif → Sipariş → İrsaliye → Fatura
- [ ] 12. Dernek yardım akışı: Talep → İnceleme → Onay → Dağıtım
- [ ] 13. RBAC: Rol tanımlama, menü/field-level güvenlik
- [ ] 14. Audit trail: Immutable log tablosu
- [ ] 15. Personel: prim, departman, gönüllü takibi
- [ ] 16. Risk/kredi limiti yönetimi (ticari cari)

## Faz 3: Finans ve Entegrasyon

- [ ] 17. E-Fatura/E-Arşiv modülü (GİB entegratör)
- [ ] 18. Banka entegrasyonu (havale/EFT otomatik eşleştirme)
- [ ] 19. Dernek makbuz sistemi (bağış alındı belgesi, cilt/evrak no)
- [ ] 20. Şartlı havuz muhasebesi
- [ ] 21. SMS otomasyon şablonları (kurban kesildi, vade hatırlatma)
- [ ] 22. Multi-tenant mimari (izole schema per tenant)
- [ ] 23. Dashboard adaptasyonu (ticari vs dernek)
- [ ] 24. Konsolide holding görünümü
