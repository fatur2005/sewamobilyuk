import { Component, OnInit, ViewChild, ElementRef } from '@angular/core';
import { Router } from '@angular/router';
@Component({
  selector: 'app-welcome',
  templateUrl: './welcome.page.html',
  styleUrls: ['./welcome.page.scss'],
  standalone: false
})
export class WelcomePage implements OnInit {

  @ViewChild('slider', { static: false }) slider!: ElementRef;
  currentSlide = 0;

  slides = [
    {
      title: 'Sewa Mobil Mewah',
      description: 'Temukan berbagai pilihan armada premium yang siap menemani perjalanan bisnis atau liburan Anda dengan kenyamanan maksimal.',
      icon: 'car-sport-outline'
    },
    {
      title: 'Mudah & Cepat',
      description: 'Proses reservasi hanya dalam hitungan menit. Verifikasi cepat tanpa ribet, langsung dari genggaman Anda.',
      icon: 'flash-outline'
    },
    {
      title: 'Aman & Terpercaya',
      description: 'Semua armada kami dirawat rutin dan dilindungi asuransi. Perjalanan Anda adalah prioritas utama kami.',
      icon: 'shield-checkmark-outline'
    }
  ];

  constructor(private router: Router) { }

  ngOnInit() {
  }

  onScroll(event: any) {
    const scrollLeft = event.target.scrollLeft;
    const clientWidth = event.target.clientWidth;
    this.currentSlide = Math.round(scrollLeft / clientWidth);
  }

  nextSlide() {
    if (this.currentSlide < this.slides.length - 1) {
      const el = this.slider.nativeElement;
      el.scrollTo({
        left: el.scrollLeft + el.clientWidth,
        behavior: 'smooth'
      });
    }
  }

  finishWelcome() {
    localStorage.setItem('hasSeenWelcome', 'true');
    this.router.navigateByUrl('/home', { replaceUrl: true });
  }
}
