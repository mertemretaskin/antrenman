# Antrenman

Google Tablo'daki 12 haftalık bir antrenman programını telefondan takip etmeyi sağlayan web uygulaması. Program ve ağırlık hesapları tabloda kalır, uygulama bunları salonda rahat okunan bir ekrana taşır ve girilen tekrarları tabloya geri yazar.

![Uygulamadan üç ekran: günün hareketleri, set kaydı ve hareketin yapılışı](ekran.png)

*Görsellerdeki hareketler ve sayılar örnektir.*

## Neler yapılabiliyor

- Haftanın A, B ve C antrenmanlarını ağırlık ve set hedefleriyle görme
- Setleri tek tek kaydetme, yanlış girilen seti düzeltme veya silme
- Set arasında dinlenme süresini takip etme
- Bir önceki antrenmanın ağırlık ve tekrarlarına bakma
- Bir hareketi tek haftalığına ya da programın kalanı için değiştirme
- Hareketin yapılışını iki açıdan hareketli çizimle izleme
- Geçmiş kayıtları haftaya veya harekete göre inceleme

## Nasıl çalışıyor

Uygulama HTML, CSS ve JavaScript ile yazıldı, harici kütüphane kullanmıyor. GitHub Pages üzerinden yayınlanıyor ve telefonun ana ekranına eklenebiliyor.

Tabloyla iletişimi bir Google Apps Script sağlıyor. Kayıtlar önce telefona yazılıyor, ardından tabloya gönderiliyor. Bu sayede internet olmadığında da antrenmana devam edilebiliyor. Sonraki haftanın ağırlığını tablodaki formüller hesaplıyor.

## Kapsam

Kişisel kullanım için geliştirildi. Çalışması için aynı düzende bir Google Tablo gerekiyor. Tablo ve antrenman kayıtları bu depoda bulunmuyor.
