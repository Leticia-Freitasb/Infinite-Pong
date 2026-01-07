const int joy1X = A1;  // VRX do Joystick 1 no A2
const int joy1Y = A0;  // VRY do Joystick 1 no A1
const int joy1Btn = 2; // SW do Joystick 1 no pino digital 3
const int btn1 = 9;    // Pushbutton adicional do Jogador 1 no digital 9

const int joy2X = A3;  // VRX do Joystick 2 no A4
const int joy2Y = A2;  // VRY do Joystick 2 no A3
const int joy2Btn = 3; // SW do Joystick 2 no pino digital 2
const int btn2 = 8;    // Pushbutton adicional do Jogador 2 no digital 8

void setup() {
  Serial.begin(9600);
  
  // Configura todos os pinos de botão com pull-up interno
  pinMode(joy1Btn, INPUT_PULLUP);
  pinMode(joy2Btn, INPUT_PULLUP);
  pinMode(btn1, INPUT_PULLUP);
  pinMode(btn2, INPUT_PULLUP);
}

void loop() {
  // Ler valores dos joysticks
  int joy1XVal = analogRead(joy1X);
  int joy1YVal = analogRead(joy1Y);
  int joy1BtnVal = digitalRead(joy1Btn);
  int btn1Val = digitalRead(btn1);
  
  int joy2XVal = analogRead(joy2X);
  int joy2YVal = analogRead(joy2Y);
  int joy2BtnVal = digitalRead(joy2Btn);
  int btn2Val = digitalRead(btn2);
  
  // Mapear para direções simples (0-4)
  // 0: neutro, 1: cima, 2: direita, 3: baixo, 4: esquerda
  int joy1Dir = getDirection(joy1XVal, joy1YVal);
  int joy2Dir = getDirection(joy2XVal, joy2YVal);
  
  // Enviar dados pela serial no formato:
  // J1:dirX,btnJoy1,btnExtra1,J2:dirY,btnJoy2,btnExtra2
  Serial.print("J1:");
  Serial.print(joy1Dir);  // Direção (0-4)
  Serial.print(",");
  Serial.print(joy1BtnVal == LOW ? "1" : "0"); // Botão joystick
  Serial.print(",");
  Serial.print(btn1Val == LOW ? "1" : "0");    // Botão extra
  Serial.print(",J2:");
  Serial.print(joy2Dir);  // Direção (0-4)
  Serial.print(",");
  Serial.print(joy2BtnVal == LOW ? "1" : "0"); // Botão joystick
  Serial.print(",");
  Serial.println(btn2Val == LOW ? "1" : "0");  // Botão extra
  
  delay(50);
}

int getDirection(int xVal, int yVal) {
  // Valores médios do joystick (ajuste conforme necessário)
  const int threshold = 200;
  const int centerMin = 400;
  const int centerMax = 600;
  
  if (xVal < centerMin - threshold) return 4; // Esquerda
  if (xVal > centerMax + threshold) return 2; // Direita
  if (yVal < centerMin - threshold) return 1; // Cima
  if (yVal > centerMax + threshold) return 3; // Baixo
  
  return 0; // Neutro
}
