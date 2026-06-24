import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { RentalService } from '../../services/rental.service';
import { ToastController, LoadingController, AlertController } from '@ionic/angular';

@Component({
  selector: 'app-booking',
  templateUrl: './booking.page.html',
  styleUrls: ['./booking.page.scss'],
  standalone: false
})
export class BookingPage implements OnInit {

  carId: string | null = null;
  car: any = null;
  isLoading = true;

  bookingData = {
    car_id: '',
    tanggal_mulai: '',
    tanggal_selesai: '',
    metode_pembayaran: 'Cash'
  };

  totalDays = 0;
  totalPrice = 0;
  paymentProofFile: File | null = null;
  
  isPaymentModalOpen = false;
  paymentId: any = null;
  minDate: string = new Date().toISOString().split('T')[0];

  branches: any[] = [];
  selectedBranchId: any = null;
  pickupMethod: string = 'ambil_di_cabang'; // 'ambil_di_cabang' or 'diantar'
  deliveryAddress: string = '';
  
  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private api: ApiService,
    private rental: RentalService,
    private toastCtrl: ToastController,
    private loadingCtrl: LoadingController,
    private alertCtrl: AlertController
  ) { }

  ngOnInit() {
    this.carId = this.route.snapshot.paramMap.get('id');
    if (this.carId) {
      this.bookingData.car_id = this.carId;
      this.loadCarDetail();
    }
    this.loadBranches();
  }

  loadBranches() {
    this.api.getBranches().subscribe({
      next: (res: any) => {
        let raw = res.data || res || [];
        this.branches = raw.map((b: any) => ({
          ...b,
          name: b.name || b.branch_name || b.nama_cabang
        }));
      },
      error: () => {
        this.branches = [
          { id: 1, name: 'Karawang Timur', address: 'Jl. Raya Karawang Timur No. 12', map_link: 'https://maps.google.com' },
          { id: 2, name: 'Karawang Barat', address: 'Jl. Raya Karawang Barat No. 45', map_link: 'https://maps.google.com' }
        ];
      }
    });
  }

  loadCarDetail() {
    this.isLoading = true;
    this.api.getCarById(this.carId!).subscribe({
      next: (res: any) => {
        this.car = res.data || res;
        this.isLoading = false;
        this.calculateTotal();
      },
      error: (err) => {
        this.isLoading = false;
        this.showToast('Gagal memuat data mobil', 'danger');
      }
    });
  }

  calculateTotal() {
    if (!this.car) return;
    
    if (this.bookingData.tanggal_mulai && this.bookingData.tanggal_selesai) {
      const start = new Date(this.bookingData.tanggal_mulai);
      const end = new Date(this.bookingData.tanggal_selesai);
      
      // Jika tanggal selesai sebelum tanggal mulai
      if (end < start) {
        this.totalDays = 0;
        this.totalPrice = 0;
        return;
      }
      
      // Hitung selisih waktu
      const diffTime = end.getTime() - start.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      this.totalDays = diffDays > 0 ? diffDays : 1; 
    } else {
      this.totalDays = 1;
    }

    const price = this.car.harga_sewa || this.car.price || 0;
    this.totalPrice = price * this.totalDays;
  }

  onFileChange(event: any) {
    if (event.target.files && event.target.files.length > 0) {
      this.paymentProofFile = event.target.files[0];
    }
  }

  async onSubmit() {
    // Check if user is logged in
    const token = localStorage.getItem('token');
    if (!token) {
      const alert = await this.alertCtrl.create({
        header: 'Login Diperlukan',
        message: 'Anda harus login terlebih dahulu untuk memesan mobil.',
        buttons: [
          { text: 'Batal', role: 'cancel' },
          { text: 'Login Sekarang', handler: () => this.router.navigate(['/login']) }
        ]
      });
      await alert.present();
      return;
    }

    if (!this.selectedBranchId) {
      this.showToast('Pilih cabang pengambilan mobil terlebih dahulu!', 'warning');
      return;
    }

    if (!this.bookingData.tanggal_mulai || !this.bookingData.tanggal_selesai) {
      this.showToast('Harap lengkapi tanggal mulai dan selesai!', 'warning');
      return;
    }

    if (this.totalDays < 1) {
      this.showToast('Durasi sewa tidak valid!', 'warning');
      return;
    }

    if (this.pickupMethod === 'diantar' && !this.deliveryAddress.trim()) {
      this.showToast('Masukkan alamat pengiriman!', 'warning');
      return;
    }

    const loading = await this.loadingCtrl.create({ message: 'Memproses pesanan...', spinner: 'circles' });
    await loading.present();

    const branchObj = this.branches.find(b => b.id === this.selectedBranchId);
    const branchName = branchObj ? (branchObj.name || branchObj.branch_name || branchObj.nama_cabang) : 'Cabang Terpilih';

    const payload = {
      data_car_id: Number(this.bookingData.car_id),
      start_date: this.bookingData.tanggal_mulai,
      end_date: this.bookingData.tanggal_selesai,
      payment_method: this.bookingData.metode_pembayaran.toLowerCase(),
      latitude: -6.3227, // Required by backend for geofencing
      longitude: 107.3376, // Required by backend for geofencing
      pickup_method: this.pickupMethod,
      branch_name: this.pickupMethod === 'ambil_di_cabang' ? branchName : null,
      delivery_address: this.pickupMethod === 'diantar' ? this.deliveryAddress : null
    };

    this.rental.addReservation(payload).subscribe({
      next: async (res: any) => {
        loading.dismiss();
        
        // Cek ID pembayaran dari response
        this.paymentId = res.payment?.id || res.data?.payment?.id || res.payment_id || res.data?.payment_id || res.id || res.data?.id; 

        if (this.bookingData.metode_pembayaran === 'Transfer') {
          // Buka modal QRIS
          this.isPaymentModalOpen = true;
        } else {
          // Cash payment atau tidak perlu upload
          this.showSuccessAlert();
        }
      },
      error: (err) => {
        loading.dismiss();
        
        let msg = err.error?.message || 'Gagal membuat reservasi';
        if (msg.toLowerCase().includes('end date field must be a date after or equal to start date')) {
          msg = 'Tanggal selesai sewa harus setelah atau sama dengan tanggal mulai sewa.';
        }
        
        this.showToast(msg, 'danger');
      }
    });
  }

  async submitPaymentProof() {
    if (!this.paymentProofFile) {
      this.showToast('Harap unggah bukti pembayaran transfer Anda!', 'warning');
      return;
    }

    const loading = await this.loadingCtrl.create({ message: 'Mengunggah bukti...', spinner: 'circles' });
    await loading.present();

    const formData = new FormData();
    formData.append('proof_payment', this.paymentProofFile);

    this.rental.uploadPembayaran(this.paymentId, formData).subscribe({
      next: () => {
        loading.dismiss();
        this.isPaymentModalOpen = false;
        this.showSuccessAlert();
      },
      error: (err) => {
        loading.dismiss();
        this.showToast('Reservasi sukses, tapi gagal unggah bukti pembayaran.', 'warning');
        this.isPaymentModalOpen = false;
        this.router.navigate(['/history']);
      }
    });
  }

  skipPaymentProof() {
    this.isPaymentModalOpen = false;
    this.showSuccessAlert();
  }

  async showSuccessAlert() {
    this.router.navigate(['/home']);
    const alert = await this.alertCtrl.create({
      header: 'Pesanan Berhasil!',
      message: 'Permintaan sewa mobil Anda telah diterima dan sedang menunggu konfirmasi.',
      backdropDismiss: false,
      buttons: [
        {
          text: 'Lihat Riwayat',
          handler: () => {
            this.router.navigate(['/history']);
          }
        }
      ]
    });
    await alert.present();
  }

  async showToast(msg: string, color: string) {
    const toast = await this.toastCtrl.create({ message: msg, duration: 2000, color: color, position: 'top' });
    toast.present();
  }
}
