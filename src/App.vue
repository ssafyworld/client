<template>
  <main class="page">
    <RouterView />
  </main>
</template>

<style>
@font-face {
  font-family: 'Galmuri11';
  src: url('/assets/fonts/Galmuri11.woff2') format('woff2');
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  font-family: system-ui, -apple-system, 'Apple SD Gothic Neo', sans-serif;
  background: #f4f6fb;
  color: #1f2430;
}

.page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
}

.card {
  width: 100%;
  max-width: 380px;
  padding: 32px;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 4px 24px rgb(0 0 0 / 8%);
}

.card h1 {
  margin: 0 0 24px;
  font-size: 24px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 16px;
  font-size: 14px;
}

.field input,
.field select {
  padding: 10px 12px;
  border: 1px solid #ccd2de;
  border-radius: 8px;
  font-size: 15px;
}

.error {
  margin: 0;
  color: #d93a3a;
  font-size: 13px;
}

.button {
  width: 100%;
  padding: 12px;
  border: 0;
  border-radius: 8px;
  background: #3396f4;
  color: #fff;
  font-size: 16px;
  cursor: pointer;
}

.button:disabled {
  opacity: 0.6;
  cursor: default;
}

.footer {
  margin: 16px 0 0;
  text-align: center;
  font-size: 14px;
}
</style>
