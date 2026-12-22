# Mis Gastos — Control de gastos diarios ($ MXN)

Aplicación web sencilla, rápida y moderna en modo oscuro diseñada primero para celular (*mobile-first*) para administrar y mejorar tus gastos diarios en pesos mexicanos (`$ MXN`), construida únicamente con **HTML, CSS y JavaScript puro**.

## Funciones incluidas

- **Presupuesto mensual**: Define tu límite mensual en `$ MXN` con una barra de progreso que cambia de color (verde `< 70%`, amarillo `70%–89%`, rojo `≥ 90%`) conforme te acercas o superas tu límite.
- **Resumen inteligente**: Muestra al inicio tu saldo disponible, margen diario sugerido, total gastado hoy y total acumulado del mes.
- **Registro rápido**: Formulario ágil para monto, concepto, categoría (`Comida`, `Transporte`, `Antojos`, `Suscripciones`, `Escuela/Trabajo`, `Otros`) y fecha automática de hoy.
- **Análisis por categoría**: Desglose visual ordenado con barras de porcentaje para identificar rápidamente en qué categoría gastas más.
- **Historial editable**: Lista de gastos recientes con filtro por categoría, eliminación en un toque y opción temporal de **Deshacer**.
- **Guardado automático**: Persistencia local mediante `localStorage` sin necesidad de servidor ni base de datos externa.

## Publicar en GitHub Pages

1. Sube los archivos (`index.html`, `styles.css`, `app.js`) a la rama `main` del repositorio.
2. En GitHub, abre **Settings → Pages**.
3. En **Source**, selecciona **Deploy from a branch**.
4. Elige la rama `main` y la carpeta `/ (root)`, y haz clic en **Save**.
5. En unos instantes tu aplicación quedará publicada y lista para abrirse desde el navegador de tu celular.