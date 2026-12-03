"""Genera docs/Plantilla-Carga-Inicial.xlsx: la plantilla de datos del cliente para cargar App Liderman."""
import sys
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

OUT = sys.argv[1] if len(sys.argv) > 1 else 'docs/Plantilla-Carga-Inicial.xlsx'
HEAD = PatternFill('solid', fgColor='3C2C85')
REQ = PatternFill('solid', fgColor='6A5AE0')
ZONAS = ['Zona 1', 'Zona 2', 'Zona 3', 'Zona 4', 'Zona 5', 'Zona 17', 'Zona 7', 'Zona 8', 'Zona 9', 'Zona 13', 'Zona 10', 'Zona 11', 'Zona 12', 'Zona 15', 'Zona 16']

SHEETS = {
    'Clientes': (['Cliente*', 'RUC', 'Latitud*', 'Longitud*', 'Contacto', 'Teléfono', 'Correo'], [
        ['Cisco Systems Ecuador', '0991234567001', -2.1710, -79.9224, 'Ing. Marcelo Paredes', '0991112233', 'm.paredes@cisco.com'],
    ]),
    'Unidades': (['Cliente*', 'Unidad*', 'Latitud*', 'Longitud*', 'Zona*', 'Líder Zonal (usuario)*', 'IMEI celular'], [
        ['Cisco Systems Ecuador', 'Data Center Principal', -2.1712, -79.9220, 'Zona 3', 'jsalas', '359123456789012'],
    ]),
    'Puntos de ronda': (['Cliente*', 'Unidad*', 'Punto*', 'Latitud*', 'Longitud*', 'Horario (HH:MM)', 'Tipo*', 'Veces por turno'], [
        ['Cisco Systems Ecuador', 'Data Center Principal', 'Garita Principal', -2.17125, -79.92195, '08:00', 'Obligatorio', 1],
        ['Cisco Systems Ecuador', 'Data Center Principal', 'Bodega', -2.17140, -79.92230, '', 'Aleatorio', 2],
    ]),
    'Usuarios Liderman': (['Nombres completos*', 'Cédula*', 'Usuario*', 'Perfil*', 'Celular', 'Correo', 'Cliente asignado', 'Unidad asignada'], [
        ['Cárdenas Izquierdo Luis Augusto', '0912345678', 'lcardenas', 'Agente', '0991234567', '', 'Cisco Systems Ecuador', 'Data Center Principal'],
        ['Salas Rengifo Jorge', '0923456789', 'jsalas', 'Líder Zonal', '0987654321', 'jsalas@liderman.com.ec', '', ''],
    ]),
    'Usuarios Cliente': (['Nombres completos*', 'Usuario*', 'Perfil*', 'Cliente*', 'Celular', 'Correo', 'Módulos visibles (separados por coma)'], [
        ['Marcelo Paredes Loor', 'mparedes.cisco', 'Jefe', 'Cisco Systems Ecuador', '0991112233', 'm.paredes@cisco.com', 'Dashboard Bitácoras, Reportería'],
    ]),
    'Colaboradores': (['Cliente*', 'Unidad*', 'Nombres completos*', 'Cédula*', 'Celular', 'Área', 'Cargo', 'Jefe inmediato', 'Estado'], [
        ['Cisco Systems Ecuador', 'Data Center Principal', 'Diana Zambrano Uribe', '0934567890', '0991112244', 'Operaciones TI', 'Analista', 'Ing. Marcelo Paredes', 'Activo'],
    ]),
}

INSTR = [
    'PLANTILLA DE CARGA INICIAL — APP LIDERMAN',
    '',
    '1. Llene cada hoja desde la fila 2. Puede borrar las filas de ejemplo. Los campos con * son obligatorios (encabezado morado).',
    '2. Coordenadas en grados decimales, como las da Google Maps al tocar un punto (ej. -2.171234, -79.922011). Ecuador: latitud entre -5 y 2, longitud entre -92 y -75.',
    '3. Los nombres de Cliente y Unidad deben escribirse igual en todas las hojas.',
    '4. Perfiles Liderman: Agente, Supervisor, Líder Zonal, Coordinador, Administrador. Perfiles Cliente: Gerente, Jefe, Operador, Supervisor.',
    '5. Usuarios: escriba el nombre de usuario sin espacios (ej. jperez). NO escriba contraseñas: el sistema genera una clave segura por usuario y entrega un archivo de credenciales.',
    '6. Los agentes con "Cliente asignado" y "Unidad asignada" quedan asignados a esa unidad (los verá el Líder Zonal y el Radar Operativo).',
    '7. Puntos de ronda: Tipo Obligatorio requiere Horario; Aleatorio puede ir sin horario. Cada punto genera su QR en el SOC (Socios Estratégicos / Marcaciones).',
    '8. IMEI: opcional, 15 dígitos (en el celular marque *#06#).',
    '9. Los horarios de turnos se cargan aparte en el SOC → Horarios, con su formato Excel actual por zona.',
    '',
    'Información confidencial, propiedad de Asevig Liderman Cia. Ltda. Trátela según la Ley Orgánica de Protección de Datos Personales.',
]

wb = Workbook()
ws = wb.active
ws.title = 'Instrucciones'
for i, line in enumerate(INSTR, 1):
    c = ws.cell(row=i, column=1, value=line)
    c.alignment = Alignment(wrap_text=True, vertical='top')
    if i == 1:
        c.font = Font(bold=True, size=14, color='3C2C85')
ws.column_dimensions['A'].width = 120

for name, (cols, examples) in SHEETS.items():
    sh = wb.create_sheet(name)
    for j, col in enumerate(cols, 1):
        c = sh.cell(row=1, column=j, value=col)
        c.font = Font(bold=True, color='FFFFFF')
        c.fill = REQ if col.endswith('*') else HEAD
        c.alignment = Alignment(wrap_text=True, vertical='center')
        sh.column_dimensions[c.column_letter].width = max(16, len(col) + 4)
    for r, row in enumerate(examples, 2):
        for j, v in enumerate(row, 1):
            sh.cell(row=r, column=j, value=v)
    sh.freeze_panes = 'A2'
    for j, col in enumerate(cols, 1):  # text format so cédulas/IMEI keep leading zeros
        if col.startswith(('Cédula', 'IMEI', 'Celular', 'RUC', 'Teléfono')):
            for r in range(2, 2001):
                sh.cell(row=r, column=j).number_format = '@'

def validate(sheet, col_letter, options):
    dv = DataValidation(type='list', formula1='"' + ','.join(options) + '"', allow_blank=True)
    wb[sheet].add_data_validation(dv)
    dv.add(f'{col_letter}2:{col_letter}2000')

validate('Unidades', 'E', ZONAS)
validate('Puntos de ronda', 'G', ['Obligatorio', 'Aleatorio'])
validate('Usuarios Liderman', 'D', ['Agente', 'Supervisor', 'Líder Zonal', 'Coordinador', 'Administrador'])
validate('Usuarios Cliente', 'C', ['Gerente', 'Jefe', 'Operador', 'Supervisor'])
validate('Colaboradores', 'I', ['Activo', 'Con Permiso', 'Vacaciones'])
wb.save(OUT)
print('OK', OUT)
