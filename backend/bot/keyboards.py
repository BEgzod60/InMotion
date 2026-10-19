from aiogram.types import KeyboardButton, ReplyKeyboardMarkup, ReplyKeyboardRemove

share_contact_kb = ReplyKeyboardMarkup(
    keyboard=[[KeyboardButton(text="📱 Raqamni ulashish", request_contact=True)]],
    resize_keyboard=True,
    one_time_keyboard=True,
)

remove_kb = ReplyKeyboardRemove()
