
import {
  Component,
  OnInit,
  AfterViewInit,
  OnDestroy,
  ElementRef,
  ViewChild
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';

import Chart from 'chart.js/auto';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    RouterLinkActive,
    MatIconModule,
    MatButtonModule
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss'
})
export class Dashboard implements OnInit, AfterViewInit, OnDestroy {

  @ViewChild('incomeExpenseCanvas')
  chartCanvas!: ElementRef<HTMLCanvasElement>;

  private incomeExpenseChart?: Chart;

  isDarkMode = false;
  userName = 'User';

  navigationItems = [
    { label: 'Dashboard', icon: 'dashboard', route: '/dashboard' },
    { label: 'Transactions', icon: 'receipt_long', route: '/transactions' },
    { label: 'Budgets', icon: 'account_balance_wallet', route: '/budgets' },
    { label: 'Reports', icon: 'bar_chart', route: '/reports' }
  ];

  summaryCards = [
    {
      title: 'Total Balance',
      amount: 125000,
      icon: 'account_balance_wallet',
      color: 'balance',
      description: 'Available balance'
    },
    {
      title: 'Total Income',
      amount: 60000,
      icon: 'trending_up',
      color: 'income',
      description: 'This month'
    },
    {
      title: 'Total Expenses',
      amount: 14500,
      icon: 'trending_down',
      color: 'expense',
      description: 'This month'
    },
    {
      title: 'Savings',
      amount: 45500,
      icon: 'savings',
      color: 'savings',
      description: 'Saved this month'
    }
  ];

  // Monthly chart data
  chartMonths = ['January', 'February', 'March', 'April', 'May', 'June'];

  incomeData = [45000, 52000, 48000, 65000, 58000, 60000];

  expenseData = [22000, 28000, 25000, 35000, 30000, 14500];

  ngOnInit() {

    // Get logged-in user
    const user = localStorage.getItem('user');

    if (user) {
      const userData = JSON.parse(user);
      this.userName = userData.fullName || 'User';
    }

    // Restore saved theme
    const savedTheme = localStorage.getItem('spendwise-theme');

    this.isDarkMode = savedTheme === 'dark';
  }

  ngAfterViewInit() {
    this.createIncomeExpenseChart();
  }

  createIncomeExpenseChart() {

    if (!this.chartCanvas) return;

    // Destroy previous chart if it exists
    this.incomeExpenseChart?.destroy();

    const textColor = this.isDarkMode ? '#cbd5e1' : '#64748b';
    const gridColor = this.isDarkMode ? '#334155' : '#e2e8f0';

    this.incomeExpenseChart = new Chart(
      this.chartCanvas.nativeElement,
      {
        type: 'bar',

        data: {
          labels: this.chartMonths,

          datasets: [
            {
              label: 'Income',
              data: this.incomeData,
              backgroundColor: '#0f766e',
              borderRadius: 6,
              barThickness: 18
            },
            {
              label: 'Expenses',
              data: this.expenseData,
              backgroundColor: '#f97316',
              borderRadius: 6,
              barThickness: 18
            }
          ]
        },

        options: {
          responsive: true,
          maintainAspectRatio: false,

          interaction: {
            mode: 'index',
            intersect: false
          },

          plugins: {
            legend: {
              position: 'top',
              align: 'end',

              labels: {
                color: textColor,
                usePointStyle: true,
                pointStyle: 'circle',
                padding: 20
              }
            },

            tooltip: {
              callbacks: {
                label: (context) => {
                  const value = context.parsed.y ?? 0;

                  return `${context.dataset.label}: ₹${value.toLocaleString('en-IN')}`;
                }
              }
            }
          },

          scales: {
            x: {
              grid: {
                display: false
              },
              ticks: {
                color: textColor
              }
            },

            y: {
              beginAtZero: true,

              ticks: {
                color: textColor,
                callback: (value) => `₹${Number(value) / 1000}k`
              },

              grid: {
                color: gridColor
              }
            }
          }
        }
      }
    );
  }

  toggleTheme() {

    this.isDarkMode = !this.isDarkMode;

    localStorage.setItem(
      'spendwise-theme',
      this.isDarkMode ? 'dark' : 'light'
    );

    // Recreate chart with updated theme colors
    this.createIncomeExpenseChart();
  }

  ngOnDestroy() {
    this.incomeExpenseChart?.destroy();
  }
}
