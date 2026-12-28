FROM node:20-alpine

WORKDIR /app

# Bağımlılıkları kur (yalnızca production paketleri)
COPY package*.json ./
RUN npm install --omit=dev

# Uygulama dosyalarını kopyala
COPY . .

# Yüklenen fotoğraflar/videolar için dizin oluştur
RUN mkdir -p public/uploads

EXPOSE 3000

CMD ["npm", "start"]
